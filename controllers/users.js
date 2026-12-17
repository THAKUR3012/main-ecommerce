import { eq } from 'drizzle-orm';
import { db } from '../db/index.js';
import { users, products } from '../db/schema.js';
import logger from '../services/logger.js';
import { createAPIError } from '../utils/APIError.js';

export const getCart = async (req, res, next) => {
    const userId = Number(req.user.user_id);
    try {
        const [user] = await db
            .select({ cart: users.cart })
            .from(users)
            .where(eq(users.id, userId))
            .limit(1);

        logger.info(`Cart of user ${userId} fetched successfully`);
        return res.status(200).json({
            success: true,
            cart: user?.cart ?? [],
        });
    } catch (error) {
        logger.error(`Error fetching cart of user ${userId}: ${error.message}`);
        next(error);
    }
};

export const getProfile = async (req, res, next) => {
    const userId = Number(req.user.user_id);
    try {
        const [user] = await db
            .select({
                id: users.id,
                firstName: users.firstName,
                lastName: users.lastName,
                email: users.email,
                cart: users.cart,
                address: users.address,
                occupation: users.occupation,
            })
            .from(users)
            .where(eq(users.id, userId))
            .limit(1);

        logger.info(`Profile of user ${userId} fetched successfully`);
        return res.status(200).json({
            success: true,
            user,
        });
    } catch (error) {
        logger.error(`Error fetching profile of user ${userId}: ${error.message}`);
        next(error);
    }
};

export const addToCart = async (req, res, next) => {
    const productId = Number(req.query.id);
    const userId = Number(req.user.user_id);
    try {
        if (!Number.isInteger(productId) || productId <= 0) {
            return next(createAPIError(404, true, 'Product not found'));
        }

        const [product] = await db
            .select({ id: products.id })
            .from(products)
            .where(eq(products.id, productId))
            .limit(1);

        if (!product) return next(createAPIError(404, true, 'Product not found'));

        const [user] = await db
            .select({ cart: users.cart })
            .from(users)
            .where(eq(users.id, userId))
            .limit(1);

        const cart = Array.isArray(user.cart) ? [...user.cart] : [];
        const existingIndex = cart.findIndex((item) => Number(item.productId) === productId);

        if (existingIndex !== -1) {
            cart[existingIndex] = {
                ...cart[existingIndex],
                quantity: cart[existingIndex].quantity + 1,
            };
        } else {
            cart.push({ productId, quantity: 1 });
        }

        await db.update(users).set({ cart }).where(eq(users.id, userId));

        logger.info(`Product ${productId} added to cart of user ${userId}`);
        res.status(200).json({ success: true, cart });
    } catch (error) {
        logger.error(`Error while adding product ${productId} to cart of user ${userId}: ${error.message}`);
        next(error);
    }
};

export const deleteFromCart = async (req, res, next) => {
    const productId = Number(req.query.id);
    const single = req.query.single ?? 'true';
    const userId = Number(req.user.user_id);
    try {
        const [user] = await db
            .select({ cart: users.cart })
            .from(users)
            .where(eq(users.id, userId))
            .limit(1);

        const cart = Array.isArray(user.cart) ? [...user.cart] : [];
        const existingIndex = cart.findIndex((item) => Number(item.productId) === productId);

        if (existingIndex !== -1) {
            if (single !== 'false' && cart[existingIndex].quantity > 1) {
                cart[existingIndex] = {
                    ...cart[existingIndex],
                    quantity: cart[existingIndex].quantity - 1,
                };
            } else {
                cart.splice(existingIndex, 1);
            }

            await db.update(users).set({ cart }).where(eq(users.id, userId));

            logger.info(`Product ${productId} deleted from cart of user ${userId}`);
            res.status(200).json({ success: true, cart });
        } else {
            logger.error(`Product ${productId} not found in cart of user ${userId}`);
            return next(createAPIError(400, true, 'Product not found in cart'));
        }
    } catch (error) {
        logger.error(`Error while deleting product ${productId} from cart of user ${userId}: ${error.message}`);
        next(error);
    }
};
