import crypto from 'crypto';
import _ from 'lodash';
import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import { db } from '../db/index.js';
import { orders, products, users } from '../db/schema.js';
import { razorpayInstance } from '../services/razorpay.js';
import logger, { adminLogger } from '../services/logger.js';
import { createAPIError } from '../utils/APIError.js';
import { baseUrl } from '../app.js';
import { enrichOrderWithProducts, enrichOrdersWithProducts } from '../utils/orderHelpers.js';

const USER_ORDER_PRODUCT_FIELDS = {
    id: products.id,
    name: products.name,
    description: products.description,
    cost: products.cost,
    imageUrl: products.imageUrl,
};

export const checkoutProduct = async (req, res, next) => {
    try {
        const userId = Number(req.user.user_id);
        const productId = Number(req.query.id);
        const quantity = Number(req.query.quantity ?? 1);

        if (!Number.isInteger(productId) || productId <= 0) {
            return next(createAPIError(404, true, 'Product not found'));
        }

        const [product] = await db
            .select()
            .from(products)
            .where(eq(products.id, productId))
            .limit(1);

        if (!product) return next(createAPIError(404, true, 'Product not found'));
        if (product.quantity < quantity) {
            logger.error(`Product ${productId} out of stock`);
            adminLogger.error(`Product ${productId} out of stock`);
            return next(createAPIError(400, true, 'Product out of stock'));
        }

        const options = {
            amount: Number(product.cost * quantity * 100),
            currency: 'INR',
        };
        const order = await razorpayInstance.orders.create(options);

        const [user] = await db
            .select({ address: users.address })
            .from(users)
            .where(eq(users.id, userId))
            .limit(1);

        const orderProducts = [{ productId, quantity }];

        const pendingOrders = await db
            .select()
            .from(orders)
            .where(and(eq(orders.userId, userId), eq(orders.paymentStatus, 'Pending')));

        const prevOrder = pendingOrders.find(
            (existing) =>
                Array.isArray(existing.products) &&
                existing.products.length === 1 &&
                Number(existing.products[0].productId) === productId &&
                Number(existing.products[0].quantity) === quantity
        );

        if (prevOrder) {
            await db
                .update(orders)
                .set({ paymentId: order.id })
                .where(eq(orders.id, prevOrder.id));
        } else {
            await db.insert(orders).values({
                userId,
                products: orderProducts,
                paymentId: order.id,
                paymentStatus: 'Pending',
                totalCost: product.cost * quantity,
                address: user.address,
                deliveryStatus: 'Pending',
            });
        }

        logger.info(`Order created for user ${userId} for product ${productId}`);
        res.status(200).json({
            success: true,
            order,
        });
    } catch (error) {
        logger.error(`Error while creating order: ${error.message}`);
        next(error);
    }
};

export const checkoutCart = async (req, res, next) => {
    try {
        const userId = Number(req.user.user_id);
        const [user] = await db
            .select({ cart: users.cart, address: users.address })
            .from(users)
            .where(eq(users.id, userId))
            .limit(1);

        const cart = Array.isArray(user?.cart) ? user.cart : [];
        if (cart.length === 0) {
            logger.error(`User ${userId} has no products in cart`);
            return next(createAPIError(400, true, 'Cart is empty'));
        }

        const productIds = cart.map((item) => Number(item.productId));
        const dbProducts = await db
            .select()
            .from(products)
            .where(inArray(products.id, productIds));

        let totalAmount = 0;
        for (const product of dbProducts) {
            const cartItem = cart.find((item) => Number(item.productId) === product.id);
            if (!cartItem) continue;
            if (product.quantity < cartItem.quantity) {
                logger.error(`Product ${product.id} out of stock`);
                adminLogger.error(`Product ${product.id} out of stock`);
                return next(createAPIError(400, true, 'Product out of stock'));
            }
            totalAmount += product.cost * cartItem.quantity;
        }

        const options = {
            amount: Number(totalAmount * 100),
            currency: 'INR',
        };
        const order = await razorpayInstance.orders.create(options);

        const normalizedCart = cart.map((item) => ({
            productId: Number(item.productId),
            quantity: Number(item.quantity),
        }));

        const pendingOrders = await db
            .select()
            .from(orders)
            .where(and(eq(orders.userId, userId), eq(orders.paymentStatus, 'Pending')));

        const prevOrder = pendingOrders.find((existing) => {
            const existingProducts = (existing.products || []).map((item) => ({
                productId: Number(item.productId),
                quantity: Number(item.quantity),
            }));
            return (
                existingProducts.length === normalizedCart.length &&
                _.isEmpty(_.xorWith(existingProducts, normalizedCart, _.isEqual))
            );
        });

        if (prevOrder) {
            await db
                .update(orders)
                .set({ paymentId: order.id })
                .where(eq(orders.id, prevOrder.id));
        } else {
            await db.insert(orders).values({
                userId,
                products: normalizedCart,
                paymentId: order.id,
                paymentStatus: 'Pending',
                totalCost: totalAmount,
                address: user.address,
                deliveryStatus: 'Pending',
            });
        }

        await db.update(users).set({ cart: [] }).where(eq(users.id, userId));

        logger.info(`Order created for user ${userId} for products ${JSON.stringify(normalizedCart)}`);
        res.status(200).json({
            success: true,
            order,
        });
    } catch (error) {
        logger.error(`Error while creating order: ${error.message}`);
        next(error);
    }
};

export const checkoutOrder = async (req, res, next) => {
    try {
        const userId = Number(req.user.user_id);
        const orderId = Number(req.query.id);

        if (!Number.isInteger(orderId) || orderId <= 0) {
            return next(createAPIError(404, true, 'Order not found'));
        }

        const [savedOrder] = await db
            .select()
            .from(orders)
            .where(eq(orders.id, orderId))
            .limit(1);

        if (!savedOrder) {
            logger.error(`Order ${orderId} not found`);
            return next(createAPIError(404, true, 'Order not found'));
        }
        if (savedOrder.userId !== userId) {
            logger.error(`User ${userId} not authorized to checkout order ${orderId}`);
            return next(createAPIError(401, true, 'User not authorized to checkout this order'));
        }
        if (savedOrder.paymentStatus === 'Confirmed') {
            logger.error(`Order ${orderId} already confirmed`);
            return next(createAPIError(400, true, 'Order already confirmed'));
        }

        const options = {
            amount: Number(savedOrder.totalCost * 100),
            currency: 'INR',
        };
        const order = await razorpayInstance.orders.create(options);

        await db
            .update(orders)
            .set({ paymentId: order.id })
            .where(eq(orders.id, orderId));

        logger.info(`Order updated for user ${userId} for products ${JSON.stringify(savedOrder.products)}`);
        res.status(200).json({
            success: true,
            order,
        });
    } catch (error) {
        logger.error(`Error while creating order: ${error.message}`);
        next(error);
    }
};

export const paymentVerification = async (req, res, next) => {
    try {
        const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;

        const body = razorpay_order_id + '|' + razorpay_payment_id;

        const expectedSignature = crypto
            .createHmac('sha256', process.env.RAZORPAY_API_SECRET)
            .update(body.toString())
            .digest('hex');

        const isAuthentic = expectedSignature === razorpay_signature;
        const [order] = await db
            .select()
            .from(orders)
            .where(eq(orders.paymentId, razorpay_order_id))
            .limit(1);

        if (isAuthentic) {
            await db
                .update(orders)
                .set({ paymentStatus: 'Confirmed' })
                .where(eq(orders.id, order.id));

            await Promise.all(
                (order.products || []).map((item) =>
                    db
                        .update(products)
                        .set({
                            quantity: sql`${products.quantity} - ${Number(item.quantity)}`,
                        })
                        .where(eq(products.id, Number(item.productId)))
                )
            );

            logger.info(`Payment verified for order ${order.id}`);
            res.redirect(`${baseUrl}/paymentsuccess?reference=${order.id}`);
        } else {
            logger.error(`Payment verification failed for order ${order.id}`);
            res.redirect(`${baseUrl}/paymentfailure?reference=${order.id}`);
        }
    } catch (error) {
        logger.error(`Error while verifying payment: ${error.message}`);
        next(error);
    }
};

export const getOrder = async (req, res, next) => {
    try {
        const orderId = Number(req.params.id);
        if (!Number.isInteger(orderId) || orderId <= 0) {
            return next(createAPIError(404, true, 'Order not found'));
        }

        const [order] = await db
            .select({
                id: orders.id,
                userId: orders.userId,
                products: orders.products,
                paymentId: orders.paymentId,
                paymentStatus: orders.paymentStatus,
                totalCost: orders.totalCost,
                address: orders.address,
                deliveryStatus: orders.deliveryStatus,
            })
            .from(orders)
            .where(eq(orders.id, orderId))
            .limit(1);

        if (!order) {
            return next(createAPIError(404, true, 'Order not found'));
        }

        if (order.userId !== Number(req.user.user_id)) {
            logger.error(`User ${req.user.user_id} not authorized to view order ${req.params.id}`);
            return next(createAPIError(404, true, 'User not authorized to view this order'));
        }

        const enrichedOrder = await enrichOrderWithProducts(order, USER_ORDER_PRODUCT_FIELDS);

        logger.info(`Order ${req.params.id} fetched for user ${req.user.user_id}`);
        res.status(200).json({ success: true, order: enrichedOrder });
    } catch (error) {
        logger.error(`Error while fetching order ${req.params.id}: ${error.message}`);
        next(error);
    }
};

export const getUserOrders = async (req, res, next) => {
    try {
        const { page = 1, limit = 10, sort = 'desc' } = req.query;
        const pageNum = Math.max(1, Number(page) || 1);
        const limitNum = Math.max(1, Number(limit) || 10);
        const offset = (pageNum - 1) * limitNum;

        const userOrders = await db
            .select({
                id: orders.id,
                userId: orders.userId,
                products: orders.products,
                paymentId: orders.paymentId,
                paymentStatus: orders.paymentStatus,
                totalCost: orders.totalCost,
                address: orders.address,
                deliveryStatus: orders.deliveryStatus,
            })
            .from(orders)
            .where(eq(orders.userId, Number(req.user.user_id)))
            .orderBy(
                sort === 'asc' ? asc(orders.updatedAt) : desc(orders.updatedAt),
                sort === 'asc' ? asc(orders.id) : desc(orders.id)
            )
            .limit(limitNum)
            .offset(offset);

        const ordersWithProducts = await enrichOrdersWithProducts(
            userOrders,
            USER_ORDER_PRODUCT_FIELDS
        );

        logger.info(`Orders fetched for user ${req.user.user_id}`);
        res.status(200).json({ success: true, orders: ordersWithProducts });
    } catch (error) {
        logger.error(`Error while fetching orders: ${error.message}`);
        next(error);
    }
};
