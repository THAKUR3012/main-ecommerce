import { and, asc, desc, eq, like } from 'drizzle-orm';
import { db } from '../db/index.js';
import { products, orders } from '../db/schema.js';
import logger from '../services/logger.js';
import { createAPIError } from '../utils/APIError.js';

export const getProducts = async (req, res, next) => {
    try {
        const { page = 1, limit = 10, query: searchTerm = null, sort = 'desc' } = req.query;
        const pageNum = Math.max(1, Number(page) || 1);
        const limitNum = Math.max(1, Number(limit) || 10);
        const offset = (pageNum - 1) * limitNum;

        let queryBuilder = db
            .select({
                id: products.id,
                name: products.name,
                cost: products.cost,
                imageUrl: products.imageUrl,
                rating: products.rating,
                quantity: products.quantity,
            })
            .from(products);

        if (searchTerm) {
            queryBuilder = queryBuilder.where(like(products.name, `%${searchTerm}%`));
        }

        const productList = await queryBuilder
            .orderBy(sort === 'asc' ? asc(products.cost) : desc(products.cost))
            .limit(limitNum)
            .offset(offset);

        if (searchTerm) logger.info(`Products searched successfully for: ${searchTerm}`);
        else logger.info('All products fetched successfully');

        res.status(200).json({ success: true, products: productList });
    } catch (error) {
        logger.error(`Error while getting all products: ${error.message}`);
        next(error);
    }
};

export const getProduct = async (req, res, next) => {
    try {
        const productId = Number(req.params.id);
        if (!Number.isInteger(productId) || productId <= 0) {
            return next(createAPIError(404, true, `Product ${req.params.id} not found`));
        }

        const userId = req.user ? Number(req.user.user_id) : null;

        const [product] = await db
            .select({
                id: products.id,
                name: products.name,
                description: products.description,
                cost: products.cost,
                imageUrl: products.imageUrl,
                ratings: products.ratings,
                rating: products.rating,
            })
            .from(products)
            .where(eq(products.id, productId))
            .limit(1);

        if (!product) {
            return next(createAPIError(404, true, `Product ${req.params.id} not found`));
        }

        let userRating = null;
        if (userId) {
            const ratings = Array.isArray(product.ratings) ? product.ratings : [];
            const userRatingObj = ratings.find((r) => Number(r.userId) === userId);
            if (userRatingObj) {
                userRating = userRatingObj.value;
            }
        }

        const simplifiedProduct = {
            id: product.id,
            name: product.name,
            description: product.description,
            cost: product.cost,
            imageUrl: product.imageUrl,
            rating: product.rating,
            userRating,
        };

        logger.info(`Product ${req.params.id} fetched successfully`);
        res.status(200).json({ success: true, product: simplifiedProduct });
    } catch (error) {
        logger.error(`Error while getting product ${req.params.id}: ${error.message}`);
        next(error);
    }
};

export const rateProduct = async (req, res, next) => {
    try {
        const { rating } = req.body;
        const userId = Number(req.user.user_id);
        const productId = Number(req.params.id);

        if (!Number.isInteger(productId) || productId <= 0) {
            return next(createAPIError(404, true, `Product ${req.params.id} not found`));
        }

        const confirmedOrders = await db
            .select({ products: orders.products })
            .from(orders)
            .where(and(eq(orders.userId, userId), eq(orders.paymentStatus, 'Confirmed')));

        const hasUserOrdered = confirmedOrders.some((order) =>
            (order.products || []).some((p) => Number(p.productId) === productId)
        );

        if (!hasUserOrdered) {
            logger.error(`User ${userId} has not ordered product ${productId} yet.`);
            return next(createAPIError(400, true, 'User has not ordered this product yet.'));
        }

        const [product] = await db
            .select({ id: products.id, ratings: products.ratings })
            .from(products)
            .where(eq(products.id, productId))
            .limit(1);

        if (!product) {
            return next(createAPIError(404, true, `Product ${req.params.id} not found`));
        }

        const ratings = Array.isArray(product.ratings) ? [...product.ratings] : [];
        const existingRatingIndex = ratings.findIndex((r) => Number(r.userId) === userId);
        const numericRating = Number(rating);

        if (existingRatingIndex !== -1) {
            ratings[existingRatingIndex] = { userId, value: numericRating };
        } else {
            ratings.push({ userId, value: numericRating });
        }

        const avgRating =
            ratings.reduce((sum, r) => sum + Number(r.value), 0) / ratings.length;

        await db
            .update(products)
            .set({ ratings, rating: avgRating })
            .where(eq(products.id, productId));

        logger.info(`Product ${req.params.id} rated successfully by user ${userId}`);
        res.status(200).json({ success: true, message: 'Rating updated successfully' });
    } catch (error) {
        logger.error(`Error while rating product ${req.params.id}: ${error.message}`);
        next(error);
    }
};
