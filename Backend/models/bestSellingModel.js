import pool from '../config/db.js';

export const fetchTopProducts = async (from, to) => {
  const [rows] = await pool.query(`
    SELECT s.product_id, p.product_name, p.image, SUM(s.quantity) AS units FROM (
      SELECT sd.product_id, sd.quantity FROM sale_details sd
      JOIN sale sa ON sa.sale_id = sd.sale_id
      WHERE sa.sale_type = 'direct' AND sa.sale_date >= ? AND sa.sale_date < ?
      UNION ALL
      SELECT od.product_id, od.quantity FROM order_details od
      JOIN customer_order co ON co.order_id = od.order_id
      WHERE co.order_status = 'Completed' AND co.order_date >= ? AND co.order_date < ?
    ) s
    JOIN product p ON p.product_id = s.product_id
    GROUP BY s.product_id, p.product_name, p.image
    ORDER BY units DESC, p.product_name
    LIMIT 5
  `, [from, to, from, to]);
  return rows;
};

export const fetchBottomProducts = async (from, to) => {
  const [rows] = await pool.query(`
    SELECT p.product_id, p.product_name, p.image,
           COALESCE(SUM(s.quantity), 0) AS units
    FROM product p
    LEFT JOIN (
      SELECT sd.product_id, sd.quantity FROM sale_details sd
      JOIN sale sa ON sa.sale_id = sd.sale_id
      WHERE sa.sale_type = 'direct' AND sa.sale_date >= ? AND sa.sale_date < ?
      UNION ALL
      SELECT od.product_id, od.quantity FROM order_details od
      JOIN customer_order co ON co.order_id = od.order_id
      WHERE co.order_status = 'Completed' AND co.order_date >= ? AND co.order_date < ?
    ) s ON s.product_id = p.product_id
    WHERE p.status = 'active'
    GROUP BY p.product_id, p.product_name, p.image
    ORDER BY units ASC, p.product_name
    LIMIT 5
  `, [from, to, from, to]);
  return rows;
};
