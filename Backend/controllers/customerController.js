import * as customerService from "../services/customerService.js";

const sendError = (res, e) => {
  console.log(e);
  res.status(e.statusCode || 500).json({ error: `${e.message || "Internal Server Error"}` });
};

export const fetchProducts = async (req, res) => {
  try {
    res.status(200).json(await customerService.fetchProducts());
  } catch (e) {
    sendError(res, e);
  }
};

export const fetchPromotions = async (req, res) => {
  try {
    res.status(200).json(await customerService.fetchPromotions());
  } catch (e) {
    sendError(res, e);
  }
};

// body: { items: [{ productId, quantity }], voucherCode }
export const quoteCart = async (req, res) => {
  try {
    const { items, voucherCode } = req.body;
    res.status(200).json(await customerService.quoteCart(items, voucherCode));
  } catch (e) {
    sendError(res, e);
  }
};

export const fetchMyOrders = async (req, res) => {
  try {
    const { orderNo } = req.query;
    res.status(200).json(await customerService.fetchMyOrders(req.user.id, orderNo));
  } catch (e) {
    sendError(res, e);
  }
};

export const fetchMyOrder = async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(404).json({ error: "Order does not exist!" });
    res.status(200).json(await customerService.fetchMyOrderById(id));
  } catch (e) {
    sendError(res, e);
  }
};

// body: { customerName, paymentMethod, paymentRefNo, voucherCode, items: [{ productId, quantity }] }
export const checkoutOrder = async (req, res) => {
  try {
    const { customerName, paymentMethod, paymentRefNo, voucherCode, items } = req.body;
    const order = await customerService.checkoutOrder({ accountId: req.user.id, customerName, paymentMethod, paymentRefNo, voucherCode, items });
    res.status(200).json({ success: true, message: order });
  } catch (e) {
    sendError(res, e);
  }
};

export const cancelMyOrder = async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(404).json({ error: "Order does not exist!" });
    const order = await customerService.cancelMyOrder(id, req.user.id);
    res.status(200).json({ success: true, message: order });
  } catch (e) {
    sendError(res, e);
  }
};
