import * as customerModel from "../models/customerModel.js";
import CustomerValidationError from "../utils/customerValidationError.js";
import { cleanCartItems, priceCart, statusOf, today } from "./customerPricing.js";

const VOUCHER_MESSAGES = {
  notfound: "That voucher code does not exist.",
  disabled: "That voucher has been disabled.",
  scheduled: "That voucher is not active yet.",
  expired: "That voucher has expired or reached its usage limit.",
};

/* ---------- Shop (what the admin created) ---------- */

export const fetchProducts = async () => {
  return await customerModel.fetchShopProducts();
};

// Only promotions a customer can act on or look forward to: Active and Scheduled.
// Disabled and Expired ones are not sent at all.
export const fetchPromotions = async () => {
  const promotions = await customerModel.fetchPromotions();
  return promotions
    .map((p) => ({ ...p, status: statusOf(p) }))
    .filter((p) => p.status === "Active" || p.status === "Scheduled");
};

// Price of the customer's whole cart (sale discounts + voucher). Does not save anything.
export const quoteCart = async (rawItems, voucherCode) => {
  const items = cleanCartItems(rawItems);
  const products = await customerModel.fetchPricingProducts();
  const promotions = await customerModel.fetchPromotions();

  const lines = items.map(({ productId, quantity }) => {
    const product = products.find((p) => p.id === productId);
    if (!product)
      throw new CustomerValidationError("A product in your cart is no longer available.", 409);
    return { product, quantity };
  });

  return priceCart(lines, promotions, voucherCode);
};

/* ---------- Orders (always for the current session / receipt lookup) ---------- */

// Returns orders for the logged-in customer account only.
export const fetchMyOrders = async (accountId, orderNo) => {
  return await customerModel.fetchOrdersByAccountId(accountId, orderNo);
};

export const fetchMyOrderById = async (id) => {
  const order = await customerModel.findOrderById(id);
  if (order.length === 0) {
    throw new CustomerValidationError("Order does not exist!", 404);
  }
  const items = await customerModel.fetchOrderItems(id);
  return { ...order[0], items };
};

export const cancelMyOrder = async (id, accountId) => {
  const order = await customerModel.findOrderById(id);
  if (order.length === 0)
    throw new CustomerValidationError("Order does not exist!", 404);

  // Only the customer who placed the order can cancel it
  if (order[0].account_id !== accountId)
    throw new CustomerValidationError("You can only cancel your own orders.", 403);

  // Only Pending orders can be cancelled by the customer
  if (order[0].order_status !== "Pending")
    throw new CustomerValidationError(
      "This order can no longer be cancelled. Only pending orders can be cancelled.",
      409,
    );

  await customerModel.cancelOrder(id);
  return await fetchMyOrderById(id);
};

// Places the order. Prices and discounts are worked out here on the server;
// the browser only sends which products, how many, and the voucher code.
export const checkoutOrder = async (data) => {
  const customerName = String(data.customerName ?? "").trim();
  if (!customerName) throw new CustomerValidationError("Please enter your name to place an order.", 400);

  if (!["cash", "gcash"].includes(data.paymentMethod)) {
    throw new CustomerValidationError("Select a payment method!", 400);
  }

  let paymentRefNo = null;
  if (data.paymentMethod === "gcash") {
    paymentRefNo = String(data.paymentRefNo ?? "").trim();
    if (!/^[A-Za-z0-9-]{6,100}$/.test(paymentRefNo)) {
      throw new CustomerValidationError(
        "Enter the GCash reference number from your payment (letters and numbers, at least 6).",
        400,
      );
    }
  }

  const quote = await quoteCart(data.items, data.voucherCode);
  if (quote.voucher && !quote.voucher.ok) {
    throw new CustomerValidationError(
      VOUCHER_MESSAGES[quote.voucher.reason] || "Voucher cannot be used.",
      400,
    );
  }

  const lines = quote.lines.map((l) => ({
    productId: l.productId,
    quantity: l.quantity,
    unitPrice: l.unitPrice,
    discountAmount: l.discount,
    promotionId: l.promotion ? l.promotion.id : null,
    subTotal: l.total,
  }));
  const promotionIds = [...new Set(lines.map((l) => l.promotionId).filter(Boolean))];

  const orderId = await customerModel.insertCheckoutOrder(
    { accountId: data.accountId || null, customerName, paymentMethod: data.paymentMethod, paymentRefNo, totalAmount: quote.total },
    lines,
    promotionIds,
    today(),
  );
  return await fetchMyOrderById(orderId);
};
