import { and, eq } from 'drizzle-orm';
import { db } from '../../db/index.js';
import { orders, products } from '../../db/schema.js';
import { adminLogger } from '../../services/logger.js';
import { createAPIError } from '../../utils/APIError.js';
import { enrichOrderWithProducts, enrichOrdersWithProducts } from '../../utils/orderHelpers.js';

const ADMIN_ORDER_PRODUCT_FIELDS = {
    id: products.id,
    name: products.name,
    description: products.description,
    cost: products.cost,
};

export const getOrders = async (req, res, next) => {
    try {
        const isDispatcher = req.admin.role === 'Dispatcher';
        const orderList = isDispatcher
            ? await db
                  .select()
                  .from(orders)
                  .where(
                      and(
                          eq(orders.deliveryStatus, 'Pending'),
                          eq(orders.paymentStatus, 'Confirmed')
                      )
                  )
            : await db.select().from(orders);

        if (!orderList) {
            adminLogger.error('Error while fetching orders: No orders found');
            return next(createAPIError(404, false, 'No orders found'));
        }

        const ordersWithProducts = await enrichOrdersWithProducts(
            orderList,
            ADMIN_ORDER_PRODUCT_FIELDS
        );

        adminLogger.info('Orders fetched');
        res.status(200).json({
            success: true,
            orders: ordersWithProducts,
        });
    } catch (error) {
        adminLogger.error(`Error while fetching orders: ${error.message}`);
        next(error);
    }
};

export const getOrder = async (req, res, next) => {
    try {
        const orderId = Number(req.params.id);
        if (!Number.isInteger(orderId) || orderId <= 0) {
            adminLogger.error(`Error while fetching order: Order ${req.params.id} not found`);
            return next(createAPIError(404, false, 'Order not found'));
        }

        const isDispatcher = req.admin.role === 'Dispatcher';
        const condition = isDispatcher
            ? and(
                  eq(orders.id, orderId),
                  eq(orders.deliveryStatus, 'Pending'),
                  eq(orders.paymentStatus, 'Confirmed')
              )
            : eq(orders.id, orderId);

        const [order] = await db.select().from(orders).where(condition).limit(1);
        if (!order) {
            adminLogger.error(`Error while fetching order: Order ${req.params.id} not found`);
            return next(createAPIError(404, false, 'Order not found'));
        }

        const enrichedOrder = await enrichOrderWithProducts(order, ADMIN_ORDER_PRODUCT_FIELDS);

        adminLogger.info(`Order ${req.params.id} fetched`);
        res.status(200).json({
            success: true,
            order: enrichedOrder,
        });
    } catch (error) {
        adminLogger.error(`Error while fetching order: ${error.message}`);
        next(error);
    }
};

export const updateOrder = async (req, res, next) => {
    try {
        const orderId = Number(req.body.order_id);
        if (!Number.isInteger(orderId) || orderId <= 0) {
            adminLogger.error(`Error while updating order: Order ${req.body.order_id} not found`);
            return next(createAPIError(404, false, 'Order not found'));
        }

        const [order] = await db
            .select()
            .from(orders)
            .where(eq(orders.id, orderId))
            .limit(1);

        if (!order) {
            adminLogger.error(`Error while updating order: Order ${req.body.order_id} not found`);
            return next(createAPIError(404, false, 'Order not found'));
        }
        if (order.paymentStatus === 'Pending') {
            adminLogger.error(`Error while updating order: Order ${req.body.order_id} has pending payment`);
            return next(createAPIError(400, false, 'Order has pending payment'));
        }

        if (req.body.status !== 'Delivered') {
            adminLogger.error(`Error while updating order: Invalid status ${req.body.status}`);
            return next(createAPIError(400, false, 'Invalid status'));
        }

        await db
            .update(orders)
            .set({ deliveryStatus: req.body.status })
            .where(eq(orders.id, orderId));

        adminLogger.info(`Order ${req.body.order_id} updated`);
        res.status(200).json({
            success: true,
            message: 'Order updated successfully',
        });
    } catch (error) {
        adminLogger.error(`Error while updating order: ${error.message}`);
        next(error);
    }
};

export const deleteOrder = async (req, res, next) => {
    try {
        const orderId = Number(req.query.id);
        if (!Number.isInteger(orderId) || orderId <= 0) {
            adminLogger.error(`Error while deleting order: Order ${req.query.id} not found`);
            return next(createAPIError(404, false, 'Order not found'));
        }

        const [result] = await db.delete(orders).where(eq(orders.id, orderId));
        if (!result.affectedRows) {
            adminLogger.error(`Error while deleting order: Order ${req.query.id} not found`);
            return next(createAPIError(404, false, 'Order not found'));
        }

        adminLogger.info(`Order ${req.query.id} deleted`);
        res.status(200).json({ success: true });
    } catch (error) {
        adminLogger.error(`Error while deleting order: ${error.message}`);
        next(error);
    }
};
