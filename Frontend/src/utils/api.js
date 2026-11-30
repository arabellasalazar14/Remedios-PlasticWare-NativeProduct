import { API_BASE, NETWORK_ERROR } from '../constants/api.js';

async function request(path, options = {}) {
  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...options.headers,
      },
    });
  } catch {
    throw new Error(NETWORK_ERROR);
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || 'Something went wrong.');
  }
  return data;
}

const post = (path, body, token) => request(path, {
  method: 'POST',
  body: JSON.stringify(body),
  headers: token ? { Authorization: `Bearer ${token}` } : {},
});

const get = (path, token) => request(path, {
  headers: token ? { Authorization: `Bearer ${token}` } : {},
});


const toProduct = (p) => ({
  id: p.product_id,
  name: p.product_name,
  category: p.category,
  description: p.description,
  price: Number(p.price),
  stock: Number(p.stock_quantity),
  image: p.image,
});
export const fetchProducts = async () => (await request('/customer/products')).map(toProduct);

export const fetchPromotions = () => request('/customer/promotions');


export const quoteCart = (items, voucherCode) => post('/customer/quote', { items, voucherCode });


export const fetchMyOrders = (token, orderNo) =>
  get(`/customer/orders${orderNo ? `?orderNo=${encodeURIComponent(orderNo)}` : ''}`, token);

export const fetchMyOrder = (token, id) => get(`/customer/orders/${id}`, token);


export const checkout = async ({ token, customerName, paymentMethod, paymentRefNo, voucherCode, items }) =>
  (await post('/customer/orders', { customerName, paymentMethod, paymentRefNo, voucherCode, items }, token)).message;

export const cancelOrder = (token, id) =>
  request(`/customer/orders/${id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
