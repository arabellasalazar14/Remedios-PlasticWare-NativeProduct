import express from 'express';
import * as saleController from '../controllers/saleController.js';

const saleRoute = express.Router();

saleRoute.get('/orders', saleController.fetchAllOrders);
saleRoute.get('/orders/:id', saleController.fetchOrder);
saleRoute.post('/orders', saleController.createOrder);
saleRoute.put('/orders/:id/status', saleController.updateOrderStatus);
saleRoute.patch('/orders/:id/viewed', saleController.markOrderViewed);

saleRoute.get('/sales', saleController.fetchAllSales);
saleRoute.get('/sales/:id', saleController.fetchSale);
saleRoute.post('/sales', saleController.createSale);

export default saleRoute;
