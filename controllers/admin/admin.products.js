import { and, eq } from 'drizzle-orm';
import { db } from '../../db/index.js';
import { products } from '../../db/schema.js';
import { adminLogger } from '../../services/logger.js';
import { createAPIError } from '../../utils/APIError.js';

const getProductSelectFields = (role) => {
    if (role === 'Dispatcher') {
        return {
            id: products.id,
            name: products.name,
            description: products.description,
            cost: products.cost,
            imageUrl: products.imageUrl,
            quantity: products.quantity,
        };
    }

    return {
        id: products.id,
        name: products.name,
        description: products.description,
        cost: products.cost,
        imageUrl: products.imageUrl,
        rating: products.rating,
        vendorId: products.vendorId,
        quantity: products.quantity,
        createdAt: products.createdAt,
        updatedAt: products.updatedAt,
    };
};

export const createProduct = async (req, res, next) => {
    try {
        const { name, description, cost, imageUrl, quantity } = req.body;
        const vendorId = Number(req.admin.admin_id);

        const [result] = await db.insert(products).values({
            name,
            description,
            cost: Number(cost),
            imageUrl,
            quantity: Number(quantity),
            vendorId,
            ratings: [],
            rating: 0,
        });

        adminLogger.info(`Product ${result.insertId} created successfully`);
        res.status(201).json({ success: true, message: 'Product created successfully' });
    } catch (error) {
        adminLogger.error(`Error while creating product: ${error.message}`);
        next(error);
    }
};

export const deleteProduct = async (req, res, next) => {
    try {
        const { id: rawProductId } = req.query;
        const adminId = Number(req.admin.admin_id);

        if (!rawProductId) {
            adminLogger.error('Error while deleting product: No productId provided');
            return next(createAPIError(400, false, 'Bad Request'));
        }

        const productId = Number(rawProductId);
        if (!Number.isInteger(productId) || productId <= 0) {
            adminLogger.error(`Error while deleting product: Product ${rawProductId} not found`);
            return next(createAPIError(404, false, 'Product not found'));
        }

        const condition =
            req.admin.role === 'Vendor'
                ? and(eq(products.id, productId), eq(products.vendorId, adminId))
                : eq(products.id, productId);

        const [result] = await db.delete(products).where(condition);

        if (!result.affectedRows) {
            adminLogger.error(`Error while deleting product: Product ${productId} not found`);
            return next(createAPIError(404, false, 'Product not found'));
        }

        adminLogger.info(`Product ${productId} deleted successfully for admin ${adminId}`);
        res.status(200).json({ success: true, message: 'Product deleted successfully' });
    } catch (error) {
        adminLogger.error(`Error while deleting product: ${error.message}`);
        next(error);
    }
};

export const updateProduct = async (req, res, next) => {
    try {
        const { id: rawId, name, description, cost, quantity, imageUrl } = req.body;
        if (!rawId) {
            adminLogger.error('Error while updating product: No productId provided');
            return next(createAPIError(400, false, 'Bad Request'));
        }

        const productId = Number(rawId);
        const vendorId = Number(req.admin.admin_id);

        if (!Number.isInteger(productId) || productId <= 0) {
            adminLogger.error(`Error while updating product: Product ${rawId} not found`);
            return next(createAPIError(404, false, 'Product not found'));
        }

        const condition =
            req.admin.role === 'Vendor'
                ? and(eq(products.id, productId), eq(products.vendorId, vendorId))
                : eq(products.id, productId);

        const [product] = await db
            .select({ id: products.id })
            .from(products)
            .where(condition)
            .limit(1);

        if (!product) {
            adminLogger.error(`Error while updating product: Product ${productId} not found`);
            return next(createAPIError(404, false, 'Product not found'));
        }

        const updateData = {};
        if (name !== undefined) updateData.name = name;
        if (description !== undefined) updateData.description = description;
        if (cost !== undefined) updateData.cost = Number(cost);
        if (quantity !== undefined) updateData.quantity = Number(quantity);
        if (imageUrl !== undefined) updateData.imageUrl = imageUrl;

        await db.update(products).set(updateData).where(condition);

        adminLogger.info(`Product ${productId} updated successfully for admin ${vendorId}`);
        res.status(200).json({ success: true, message: 'Product updated successfully' });
    } catch (error) {
        adminLogger.error(`Error while updating product: ${error.message}`);
        next(error);
    }
};

export const getProducts = async (req, res, next) => {
    try {
        const adminId = Number(req.admin.admin_id);
        const selectFields = getProductSelectFields(req.admin.role);

        const productList =
            req.admin.role === 'Vendor'
                ? await db
                      .select(selectFields)
                      .from(products)
                      .where(eq(products.vendorId, adminId))
                : await db.select(selectFields).from(products);

        adminLogger.info(`Products fetched successfully for admin ${adminId}`);
        res.status(200).json({ success: true, products: productList });
    } catch (error) {
        adminLogger.error(`Error while fetching products: ${error.message}`);
        next(error);
    }
};

export const getProduct = async (req, res, next) => {
    try {
        const productId = Number(req.params.id);
        const vendorId = Number(req.admin.admin_id);

        if (!Number.isInteger(productId) || productId <= 0) {
            adminLogger.error(`Error while fetching product: Product ${req.params.id} not found`);
            return next(createAPIError(404, false, 'Product not found'));
        }

        const condition =
            req.admin.role === 'Vendor'
                ? and(eq(products.id, productId), eq(products.vendorId, vendorId))
                : eq(products.id, productId);

        const [product] = await db
            .select(getProductSelectFields(req.admin.role))
            .from(products)
            .where(condition)
            .limit(1);

        if (!product) {
            adminLogger.error(`Error while fetching product: Product ${req.params.id} not found`);
            return next(createAPIError(404, false, 'Product not found'));
        }

        adminLogger.info(`Product ${productId} fetched successfully for admin ${vendorId}`);
        res.status(200).json({ success: true, product });
    } catch (error) {
        adminLogger.error(`Error while fetching product: ${error.message}`);
        next(error);
    }
};
