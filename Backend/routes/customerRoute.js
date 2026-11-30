import express from "express";
import * as customerController from "../controllers/customerController.js";
import { requireAuth } from "../middleware/auth.js";

const customerRoute = express.Router();

customerRoute.get("/products", customerController.fetchProducts);
customerRoute.get("/promotions", customerController.fetchPromotions);

customerRoute.post("/quote", customerController.quoteCart);
customerRoute.get("/orders", requireAuth, customerController.fetchMyOrders);
customerRoute.get("/orders/:id", requireAuth, customerController.fetchMyOrder);
customerRoute.post("/orders", requireAuth, customerController.checkoutOrder);
customerRoute.delete("/orders/:id", requireAuth, customerController.cancelMyOrder);

export default customerRoute;
