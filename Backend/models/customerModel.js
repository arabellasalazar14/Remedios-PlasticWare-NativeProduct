import pool from "../config/db.js";
import CustomerValidationError from "../utils/customerValidationError.js";


const orderLabel = (id) => `ORD-${String(id).padStart(3, "0")}`;


export const fetchShopProducts = async () => {
  const [rows] = await pool.query(
    `SELECT product_id, product_name, category, description, price, stock_quantity, image
     FROM product WHERE status = 'active' ORDER BY product_id`,
  );
  return rows;
};

// Same products, without the (large) image, used for pricing a cart
export const fetchPricingProducts = async () => {
  const [rows] = await pool.query(
    `SELECT product_id AS id, product_name AS name, category, price,
            stock_quantity AS stock
     FROM product WHERE status = 'active'`,
  );
  return rows.map((row) => ({ ...row, price: Number(row.price) }));
};

/* ---------- Promotions (Promotions part) ---------- */

// Column names are renamed so the JSON matches what the customer screens use.
// DATE_FORMAT keeps the dates as plain "YYYY-MM-DD" text (no timezone shifting).
const PROMOTION_COLUMNS = `
  id, name, apply_to AS applyTo, type, value, code,
  DATE_FORMAT(start_date, '%Y-%m-%d') AS startDate,
  DATE_FORMAT(end_date, '%Y-%m-%d') AS endDate,
  usage_limit AS usageLimit, used, disabled`;

export const fetchPromotions = async () => {
  const [rows] = await pool.query(`SELECT ${PROMOTION_COLUMNS} FROM promotion ORDER BY id`);
  const [links] = await pool.query("SELECT promotion_id, product_id FROM promotion_product");

  return rows.map((row) => ({
    ...row,
    value: Number(row.value),
    disabled: Boolean(row.disabled),
    productIds: links.filter((l) => l.promotion_id === row.id).map((l) => l.product_id),
  }));
};

// Count one use. The checks and the +1 happen in ONE statement, so two orders at the
// same time can never go past the usage limit. Returns 1 if counted, 0 if it can't be used.
const incrementPromotionUsed = async (conn, id, today) => {
  const [result] = await conn.query(
    `UPDATE promotion SET used = used + 1
     WHERE id = ? AND disabled = 0 AND start_date <= ? AND end_date >= ?
       AND (usage_limit = 0 OR used < usage_limit)`,
    [id, today, today],
  );
  return result.affectedRows;
};

/* ---------- Orders (POS & Orders part tables) ---------- */

const MY_ORDER_COLUMNS = `co.order_id, co.account_id, co.order_no,
            COALESCE(NULLIF(co.customer_name, ''), CONCAT(ua.first_name, ' ', ua.last_name)) AS customer_name,
            DATE_FORMAT(co.order_date, '%Y-%m-%dT%H:%i:%s') AS order_date,
            DATE_FORMAT(co.updated_at, '%Y-%m-%dT%H:%i:%s') AS updated_at,
            co.order_status, co.payment_method,
            co.payment_status, co.payment_ref_no, co.total_amount,
            CAST((SELECT COALESCE(SUM(od.quantity),0)
                  FROM order_details od WHERE od.order_id = co.order_id) AS SIGNED) AS item_count,
            CAST((SELECT COALESCE(SUM(od.discount_amount),0)
                  FROM order_details od WHERE od.order_id = co.order_id) AS DECIMAL(10,2)) AS discount_total`;

// Lists orders for a specific account (newest first).
// If orderNo is given, also filters to that receipt number.
export const fetchOrdersByAccountId = async (accountId, orderNo) => {
  const no = String(orderNo ?? "").trim();
  const [rows] = await pool.query(
    `SELECT ${MY_ORDER_COLUMNS}
     FROM customer_order co
     LEFT JOIN user_account ua ON ua.account_id = co.account_id
     WHERE co.account_id = ?
     ${no ? "AND co.order_no = ?" : ""}
     ORDER BY co.order_date DESC, co.order_id DESC`,
    no ? [accountId, no] : [accountId],
  );
  return rows;
};

export const findOrderById = async (id) => {
  const [rows] = await pool.query(
    `SELECT ${MY_ORDER_COLUMNS}
     FROM customer_order co
     LEFT JOIN user_account ua ON ua.account_id = co.account_id
     WHERE co.order_id = ?`,
    [id],
  );
  return rows;
};

export const fetchOrderItems = async (orderId) => {
  const [rows] = await pool.query(
    `SELECT od.order_details_id AS id, od.product_id,
            p.product_name, od.quantity,
            od.unit_price, od.discount_amount, od.sub_total,
            od.promotion_id, pr.name AS promotion_name, pr.code AS promotion_code
     FROM order_details od
     JOIN product p ON p.product_id = od.product_id
     LEFT JOIN promotion pr ON pr.id = od.promotion_id
     WHERE od.order_id = ?
     ORDER BY od.order_details_id`,
    [orderId],
  );
  return rows;
};

// Customer checkout. Saves the order (with discounts and the GCash reference),
// counts promotion uses, and re-checks stock + price while the products are locked.
// Stock itself is NOT deducted here: the admin's POS & Orders part deducts it when
// the order is marked Completed.
// lines: [{ productId, quantity, unitPrice, discountAmount, promotionId, subTotal }]
export const insertCheckoutOrder = async (order, lines, promotionIds, today) => {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    for (const line of lines) {
      const [rows] = await connection.query(
        "SELECT product_name, price, stock_quantity, status FROM product WHERE product_id = ? FOR UPDATE",
        [line.productId],
      );
      if (rows.length === 0 || rows[0].status !== "active") {
        throw new CustomerValidationError("A product in your cart is no longer available.", 409);
      }
      const product = rows[0];
      if (Number(product.price) !== line.unitPrice) {
        throw new CustomerValidationError(
          `The price of "${product.product_name}" just changed. Please review your cart.`,
          409,
        );
      }
      if (product.stock_quantity < line.quantity) {
        throw new CustomerValidationError(
          `Not enough stock for "${product.product_name}" (${product.stock_quantity} left).`,
          409,
        );
      }
    }

    for (const promotionId of promotionIds) {
      const counted = await incrementPromotionUsed(connection, promotionId, today);
      if (counted === 0) {
        throw new CustomerValidationError(
          "A promotion in your cart is no longer available. Please review your cart.",
          409,
        );
      }
    }

    const [result] = await connection.query(
      `INSERT INTO customer_order
         (account_id, customer_name, order_date, order_status, payment_method, payment_status, payment_ref_no, total_amount)
       VALUES (?, ?, NOW(), 'Pending', ?, 'Unpaid', ?, ?)`,
      [order.accountId || null, order.customerName, order.paymentMethod, order.paymentRefNo || null, order.totalAmount],
    );
    const orderId = result.insertId;

    await connection.query("UPDATE customer_order SET order_no = ? WHERE order_id = ?", [
      orderLabel(orderId),
      orderId,
    ]);

    // discount_amount here is the TOTAL discount of the line (not per piece)
    for (const line of lines) {
      await connection.query(
        `INSERT INTO order_details
           (order_id, product_id, promotion_id, quantity, unit_price, discount_amount, sub_total)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          orderId,
          line.productId,
          line.promotionId || null,
          line.quantity,
          line.unitPrice,
          line.discountAmount,
          line.subTotal,
        ],
      );
    }

    await connection.commit();
    return orderId;
  } catch (e) {
    await connection.rollback();
    throw e;
  } finally {
    connection.release();
  }
};

export const cancelOrder = async (id) => {
  await pool.query(
    `UPDATE customer_order
     SET order_status = 'Cancelled', payment_status = 'Refunded'
     WHERE order_id = ? AND order_status = 'Pending'`,
    [id],
  );
};
