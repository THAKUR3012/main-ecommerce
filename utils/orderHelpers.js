import { inArray } from 'drizzle-orm';
import { db } from '../db/index.js';
import { products } from '../db/schema.js';

/**
 * Enrich order items (`{ productId, quantity }`) with selected product details.
 */
export const enrichOrdersWithProducts = async (orderList, productSelection) => {
    const allProductIds = [
        ...new Set(
            orderList.flatMap((order) =>
                (order.products || []).map((item) => Number(item.productId))
            ).filter((id) => Number.isInteger(id) && id > 0)
        ),
    ];

    const productMap = new Map();
    if (allProductIds.length > 0) {
        const dbProducts = await db
            .select(productSelection)
            .from(products)
            .where(inArray(products.id, allProductIds));

        for (const product of dbProducts) {
            productMap.set(product.id, product);
        }
    }

    return orderList.map((order) => ({
        ...order,
        products: (order.products || []).map((item) => ({
            product: productMap.get(Number(item.productId)) || null,
            quantity: item.quantity,
        })),
    }));
};

export const enrichOrderWithProducts = async (order, productSelection) => {
    const [enriched] = await enrichOrdersWithProducts([order], productSelection);
    return enriched;
};
