import {
    mysqlTable,
    int,
    varchar,
    double,
    json,
    mysqlEnum,
    timestamp,
    index,
} from 'drizzle-orm/mysql-core';

export const admins = mysqlTable('admins', {
    id: int('id').autoincrement().primaryKey(),
    name: varchar('name', { length: 50 }).notNull(),
    email: varchar('email', { length: 50 }).notNull().unique(),
    password: varchar('password', { length: 255 }).notNull(),
    role: mysqlEnum('role', ['Super-admin', 'Admin', 'Vendor', 'Dispatcher']).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
});

export const users = mysqlTable('users', {
    id: int('id').autoincrement().primaryKey(),
    firstName: varchar('first_name', { length: 50 }).notNull(),
    lastName: varchar('last_name', { length: 50 }).notNull(),
    email: varchar('email', { length: 50 }).notNull().unique(),
    password: varchar('password', { length: 255 }).notNull(),
    cart: json('cart').$defaultFn(() => []).notNull(),
    address: varchar('address', { length: 50 }).notNull(),
    occupation: varchar('occupation', { length: 50 }).default(null),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
});

export const products = mysqlTable(
    'products',
    {
        id: int('id').autoincrement().primaryKey(),
        name: varchar('name', { length: 50 }).notNull(),
        description: varchar('description', { length: 500 }).notNull(),
        cost: double('cost').notNull(),
        imageUrl: varchar('image_url', { length: 500 }).notNull(),
        ratings: json('ratings').$defaultFn(() => []).notNull(),
        rating: double('rating').default(0).notNull(),
        vendorId: int('vendor_id').notNull(),
        quantity: int('quantity').notNull(),
        createdAt: timestamp('created_at').defaultNow().notNull(),
        updatedAt: timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
    },
    (table) => [
        index('products_name_idx').on(table.name),
        index('products_cost_idx').on(table.cost),
        index('products_vendor_id_idx').on(table.vendorId),
    ]
);

export const orders = mysqlTable(
    'orders',
    {
        id: int('id').autoincrement().primaryKey(),
        userId: int('user_id').notNull(),
        products: json('products').notNull(),
        paymentId: varchar('payment_id', { length: 100 }).notNull().unique(),
        paymentStatus: mysqlEnum('payment_status', ['Confirmed', 'Pending']).default('Pending').notNull(),
        totalCost: double('total_cost').notNull(),
        address: varchar('address', { length: 50 }).notNull(),
        deliveryStatus: mysqlEnum('delivery_status', ['Delivered', 'Pending']).default('Pending').notNull(),
        createdAt: timestamp('created_at').defaultNow().notNull(),
        updatedAt: timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
    },
    (table) => [
        index('orders_user_id_idx').on(table.userId),
    ]
);
