import request from 'supertest';
import bcrypt from 'bcrypt';
import app from '../../app.js';
import { db, dbConnect, dbDisconnect } from '../../db/index.js';
import { admins, orders, products } from '../../db/schema.js';

describe('Order Controller', () => {
    let savedAdmins;
    let superadminToken;
    let adminToken;
    let vendorToken;
    let dispatcherToken;

    beforeAll(async () => {
        await dbConnect();
        await db.delete(admins);
        await db.delete(orders);
        await db.delete(products);
    });

    afterAll(async () => {
        await db.delete(admins);
        await db.delete(products);
        await db.delete(orders);
        await dbDisconnect();
    });

    afterEach(async () => {
        await db.delete(products);
        await db.delete(orders);
    });

    const insertSampleProducts = async () => {
        await db.insert(products).values([
            {
                name: 'Product 1',
                cost: 100,
                description: 'Product 1 description',
                imageUrl: 'https://www.google.com',
                vendorId: savedAdmins[2].id,
                quantity: 50,
                ratings: [],
                rating: 0,
            },
            {
                name: 'Product 2',
                cost: 200,
                description: 'Product 2 description',
                imageUrl: 'https://www.google.com',
                vendorId: 1234,
                quantity: 20,
                ratings: [],
                rating: 0,
            },
        ]);
        return db.select().from(products);
    };

    describe('GET /api/v1/admin/order', () => {
        it('should get tokens for all roles', async () => {
            const salt = await bcrypt.genSalt();
            const hashedPassword = await bcrypt.hash('P@ssw0rd', salt);
            await db.insert(admins).values([
                { name: 'Super', email: 'super-admin@gmail.com', password: hashedPassword, role: 'Super-admin' },
                { name: 'Admin', email: 'admin@gmail.com', password: hashedPassword, role: 'Admin' },
                { name: 'Vendor', email: 'vendor@gmail.com', password: hashedPassword, role: 'Vendor' },
                { name: 'Dispatcher', email: 'dispatcher@gmail.com', password: hashedPassword, role: 'Dispatcher' },
            ]);
            savedAdmins = await db.select().from(admins);

            let response = await request(app)
                .post('/api/v1/admin/login')
                .send({ email: savedAdmins[0].email, password: 'P@ssw0rd' })
                .set('Accept', 'application/json');
            expect(response.status).toBe(200);
            expect(response.body.success).toBe(true);
            superadminToken = response.headers['set-cookie'][0].split(';')[0];

            response = await request(app)
                .post('/api/v1/admin/login')
                .send({ email: savedAdmins[1].email, password: 'P@ssw0rd' })
                .set('Accept', 'application/json');
            expect(response.status).toBe(200);
            expect(response.body.success).toBe(true);
            adminToken = response.headers['set-cookie'][0].split(';')[0];

            response = await request(app)
                .post('/api/v1/admin/login')
                .send({ email: savedAdmins[2].email, password: 'P@ssw0rd' })
                .set('Accept', 'application/json');
            expect(response.status).toBe(200);
            expect(response.body.success).toBe(true);
            vendorToken = response.headers['set-cookie'][0].split(';')[0];

            response = await request(app)
                .post('/api/v1/admin/login')
                .send({ email: savedAdmins[3].email, password: 'P@ssw0rd' })
                .set('Accept', 'application/json');
            expect(response.status).toBe(200);
            expect(response.body.success).toBe(true);
            dispatcherToken = response.headers['set-cookie'][0].split(';')[0];
        });

        it('should get all orders for superadmin', async () => {
            const savedProducts = await insertSampleProducts();
            await db.insert(orders).values([
                {
                    userId: 1234,
                    products: [
                        { productId: savedProducts[0].id, quantity: 5 },
                        { productId: savedProducts[1].id, quantity: 2 },
                    ],
                    paymentStatus: 'Confirmed',
                    paymentId: '1234',
                    totalCost: 700,
                    address: 'Kathmandu',
                    deliveryStatus: 'Pending',
                },
                {
                    userId: 1234,
                    products: [{ productId: savedProducts[0].id, quantity: 5 }],
                    paymentId: '2345',
                    paymentStatus: 'Pending',
                    totalCost: 500,
                    address: 'Chennai',
                    deliveryStatus: 'Pending',
                },
            ]);
            const savedOrders = await db.select().from(orders);

            const response = await request(app)
                .get('/api/v1/admin/order')
                .set('Cookie', [superadminToken]);

            expect(response.status).toBe(200);
            expect(response.body.success).toBe(true);
            expect(response.body.orders.length).toBe(2);
            expect(response.body.orders).toMatchObject([
                {
                    id: savedOrders[0].id,
                    userId: 1234,
                    products: [
                        {
                            product: {
                                id: savedProducts[0].id,
                                name: 'Product 1',
                                cost: 100,
                                description: 'Product 1 description',
                            },
                            quantity: 5,
                        },
                        {
                            product: {
                                id: savedProducts[1].id,
                                name: 'Product 2',
                                cost: 200,
                                description: 'Product 2 description',
                            },
                            quantity: 2,
                        },
                    ],
                    paymentStatus: 'Confirmed',
                    paymentId: '1234',
                    totalCost: 700,
                    address: 'Kathmandu',
                    deliveryStatus: 'Pending',
                    createdAt: expect.any(String),
                    updatedAt: expect.any(String),
                },
                {
                    id: savedOrders[1].id,
                    userId: 1234,
                    products: [
                        {
                            product: {
                                id: savedProducts[0].id,
                                name: 'Product 1',
                                cost: 100,
                                description: 'Product 1 description',
                            },
                            quantity: 5,
                        },
                    ],
                    paymentStatus: 'Pending',
                    paymentId: '2345',
                    totalCost: 500,
                    address: 'Chennai',
                    deliveryStatus: 'Pending',
                    createdAt: expect.any(String),
                    updatedAt: expect.any(String),
                },
            ]);
        });

        it('should get all orders for admin', async () => {
            const savedProducts = await insertSampleProducts();
            await db.insert(orders).values([
                {
                    userId: 1234,
                    products: [
                        { productId: savedProducts[0].id, quantity: 5 },
                        { productId: savedProducts[1].id, quantity: 2 },
                    ],
                    paymentStatus: 'Confirmed',
                    paymentId: '1234',
                    totalCost: 700,
                    address: 'Kathmandu',
                    deliveryStatus: 'Pending',
                },
                {
                    userId: 1234,
                    products: [{ productId: savedProducts[0].id, quantity: 5 }],
                    paymentId: '2345',
                    paymentStatus: 'Pending',
                    totalCost: 500,
                    address: 'Chennai',
                    deliveryStatus: 'Pending',
                },
            ]);
            const savedOrders = await db.select().from(orders);

            const response = await request(app)
                .get('/api/v1/admin/order')
                .set('Cookie', [adminToken]);

            expect(response.status).toBe(200);
            expect(response.body.success).toBe(true);
            expect(response.body.orders.length).toBe(2);
            expect(response.body.orders).toMatchObject([
                {
                    id: savedOrders[0].id,
                    userId: 1234,
                    products: [
                        {
                            product: {
                                id: savedProducts[0].id,
                                name: 'Product 1',
                                cost: 100,
                                description: 'Product 1 description',
                            },
                            quantity: 5,
                        },
                        {
                            product: {
                                id: savedProducts[1].id,
                                name: 'Product 2',
                                cost: 200,
                                description: 'Product 2 description',
                            },
                            quantity: 2,
                        },
                    ],
                    paymentStatus: 'Confirmed',
                    paymentId: '1234',
                    totalCost: 700,
                    address: 'Kathmandu',
                    deliveryStatus: 'Pending',
                    createdAt: expect.any(String),
                    updatedAt: expect.any(String),
                },
                {
                    id: savedOrders[1].id,
                    userId: 1234,
                    products: [
                        {
                            product: {
                                id: savedProducts[0].id,
                                name: 'Product 1',
                                cost: 100,
                                description: 'Product 1 description',
                            },
                            quantity: 5,
                        },
                    ],
                    paymentStatus: 'Pending',
                    paymentId: '2345',
                    totalCost: 500,
                    address: 'Chennai',
                    deliveryStatus: 'Pending',
                    createdAt: expect.any(String),
                    updatedAt: expect.any(String),
                },
            ]);
        });

        it('should throw error to get orders for vendor', async () => {
            const response = await request(app)
                .get('/api/v1/admin/order')
                .set('Cookie', [vendorToken]);

            expect(response.status).toBe(403);
            expect(response.body.success).toBe(false);
            expect(response.body.error).toBe('Forbidden');
        });

        it('should get list of orders for dispatcher', async () => {
            const savedProducts = await insertSampleProducts();
            await db.insert(orders).values([
                {
                    userId: 1234,
                    products: [
                        { productId: savedProducts[0].id, quantity: 5 },
                        { productId: savedProducts[1].id, quantity: 2 },
                    ],
                    paymentStatus: 'Confirmed',
                    paymentId: '1234',
                    totalCost: 700,
                    address: 'Kathmandu',
                    deliveryStatus: 'Pending',
                },
                {
                    userId: 1234,
                    products: [{ productId: savedProducts[0].id, quantity: 5 }],
                    paymentId: '2345',
                    paymentStatus: 'Pending',
                    totalCost: 500,
                    address: 'Chennai',
                    deliveryStatus: 'Pending',
                },
                {
                    userId: 1234,
                    products: [{ productId: savedProducts[0].id, quantity: 5 }],
                    paymentStatus: 'Confirmed',
                    deliveryStatus: 'Delivered',
                    paymentId: '1245',
                    totalCost: 500,
                    address: 'Chennai',
                },
            ]);
            const savedOrders = await db.select().from(orders);

            const response = await request(app)
                .get('/api/v1/admin/order')
                .set('Cookie', [dispatcherToken]);

            expect(response.status).toBe(200);
            expect(response.body.success).toBe(true);
            expect(response.body.orders.length).toBe(1);
            expect(response.body.orders).toMatchObject([
                {
                    id: savedOrders[0].id,
                    userId: 1234,
                    products: [
                        {
                            product: {
                                id: savedProducts[0].id,
                                name: 'Product 1',
                                cost: 100,
                                description: 'Product 1 description',
                            },
                            quantity: 5,
                        },
                        {
                            product: {
                                id: savedProducts[1].id,
                                name: 'Product 2',
                                cost: 200,
                                description: 'Product 2 description',
                            },
                            quantity: 2,
                        },
                    ],
                    paymentStatus: 'Confirmed',
                    paymentId: '1234',
                    totalCost: 700,
                    address: 'Kathmandu',
                    deliveryStatus: 'Pending',
                    createdAt: expect.any(String),
                    updatedAt: expect.any(String),
                },
            ]);
        });
    });

    describe('GET /api/v1/admin/order/:id', () => {
        it('should get order for superadmin', async () => {
            const savedProducts = await insertSampleProducts();
            await db.insert(orders).values([
                {
                    userId: 1234,
                    products: [
                        { productId: savedProducts[0].id, quantity: 5 },
                        { productId: savedProducts[1].id, quantity: 2 },
                    ],
                    paymentStatus: 'Confirmed',
                    paymentId: '1234',
                    totalCost: 700,
                    address: 'Kathmandu',
                    deliveryStatus: 'Pending',
                },
                {
                    userId: 1234,
                    products: [{ productId: savedProducts[0].id, quantity: 5 }],
                    paymentId: '2345',
                    paymentStatus: 'Pending',
                    totalCost: 500,
                    address: 'Chennai',
                    deliveryStatus: 'Pending',
                },
            ]);
            const savedOrders = await db.select().from(orders);

            const response = await request(app)
                .get(`/api/v1/admin/order/${savedOrders[0].id}`)
                .set('Cookie', [superadminToken]);

            expect(response.status).toBe(200);
            expect(response.body.success).toBe(true);
            expect(response.body.order).toMatchObject({
                id: savedOrders[0].id,
                userId: 1234,
                products: [
                    {
                        product: {
                            id: savedProducts[0].id,
                            name: 'Product 1',
                            cost: 100,
                            description: 'Product 1 description',
                        },
                        quantity: 5,
                    },
                    {
                        product: {
                            id: savedProducts[1].id,
                            name: 'Product 2',
                            cost: 200,
                            description: 'Product 2 description',
                        },
                        quantity: 2,
                    },
                ],
                paymentStatus: 'Confirmed',
                paymentId: '1234',
                totalCost: 700,
                address: 'Kathmandu',
                deliveryStatus: 'Pending',
                createdAt: expect.any(String),
                updatedAt: expect.any(String),
            });
        });

        it('should get order for admin', async () => {
            const savedProducts = await insertSampleProducts();
            await db.insert(orders).values([
                {
                    userId: 1234,
                    products: [
                        { productId: savedProducts[0].id, quantity: 5 },
                        { productId: savedProducts[1].id, quantity: 2 },
                    ],
                    paymentStatus: 'Confirmed',
                    paymentId: '1234',
                    totalCost: 700,
                    address: 'Kathmandu',
                    deliveryStatus: 'Pending',
                },
                {
                    userId: 1234,
                    products: [{ productId: savedProducts[0].id, quantity: 5 }],
                    paymentId: '2345',
                    paymentStatus: 'Pending',
                    totalCost: 500,
                    address: 'Chennai',
                    deliveryStatus: 'Pending',
                },
            ]);
            const savedOrders = await db.select().from(orders);

            const response = await request(app)
                .get(`/api/v1/admin/order/${savedOrders[0].id}`)
                .set('Cookie', [adminToken]);

            expect(response.status).toBe(200);
            expect(response.body.success).toBe(true);
            expect(response.body.order).toMatchObject({
                id: savedOrders[0].id,
                userId: 1234,
                products: [
                    {
                        product: {
                            id: savedProducts[0].id,
                            name: 'Product 1',
                            cost: 100,
                            description: 'Product 1 description',
                        },
                        quantity: 5,
                    },
                    {
                        product: {
                            id: savedProducts[1].id,
                            name: 'Product 2',
                            cost: 200,
                            description: 'Product 2 description',
                        },
                        quantity: 2,
                    },
                ],
                paymentStatus: 'Confirmed',
                paymentId: '1234',
                totalCost: 700,
                address: 'Kathmandu',
                deliveryStatus: 'Pending',
                createdAt: expect.any(String),
                updatedAt: expect.any(String),
            });
        });

        it('should throw error to get order for vendor', async () => {
            const response = await request(app)
                .get('/api/v1/admin/order/1234')
                .set('Cookie', [vendorToken]);

            expect(response.status).toBe(403);
            expect(response.body.success).toBe(false);
            expect(response.body.error).toBe('Forbidden');
        });

        it('should get order for dispatcher', async () => {
            const savedProducts = await insertSampleProducts();
            await db.insert(orders).values([
                {
                    userId: 1234,
                    products: [
                        { productId: savedProducts[0].id, quantity: 5 },
                        { productId: savedProducts[1].id, quantity: 2 },
                    ],
                    paymentStatus: 'Confirmed',
                    paymentId: '1234',
                    totalCost: 700,
                    address: 'Kathmandu',
                    deliveryStatus: 'Pending',
                },
                {
                    userId: 1234,
                    products: [{ productId: savedProducts[0].id, quantity: 5 }],
                    paymentId: '2345',
                    paymentStatus: 'Pending',
                    totalCost: 500,
                    address: 'Chennai',
                    deliveryStatus: 'Pending',
                },
                {
                    userId: 1234,
                    products: [{ productId: savedProducts[0].id, quantity: 5 }],
                    paymentStatus: 'Confirmed',
                    deliveryStatus: 'Delivered',
                    paymentId: '1245',
                    totalCost: 500,
                    address: 'Chennai',
                },
            ]);
            const savedOrders = await db.select().from(orders);

            const response = await request(app)
                .get(`/api/v1/admin/order/${savedOrders[0].id}`)
                .set('Cookie', [dispatcherToken]);

            expect(response.status).toBe(200);
            expect(response.body.success).toBe(true);
            expect(response.body.order).toMatchObject({
                id: savedOrders[0].id,
                userId: 1234,
                products: [
                    {
                        product: {
                            id: savedProducts[0].id,
                            name: 'Product 1',
                            cost: 100,
                            description: 'Product 1 description',
                        },
                        quantity: 5,
                    },
                    {
                        product: {
                            id: savedProducts[1].id,
                            name: 'Product 2',
                            cost: 200,
                            description: 'Product 2 description',
                        },
                        quantity: 2,
                    },
                ],
                paymentStatus: 'Confirmed',
                paymentId: '1234',
                totalCost: 700,
                address: 'Kathmandu',
                deliveryStatus: 'Pending',
                createdAt: expect.any(String),
                updatedAt: expect.any(String),
            });
        });

        it('should throw error to get order that is delivered or not paid for dispatcher', async () => {
            const savedProducts = await insertSampleProducts();
            await db.insert(orders).values([
                {
                    userId: 1234,
                    products: [
                        { productId: savedProducts[0].id, quantity: 5 },
                        { productId: savedProducts[1].id, quantity: 2 },
                    ],
                    paymentStatus: 'Confirmed',
                    paymentId: '1234',
                    totalCost: 700,
                    address: 'Kathmandu',
                    deliveryStatus: 'Pending',
                },
                {
                    userId: 1234,
                    products: [{ productId: savedProducts[0].id, quantity: 5 }],
                    paymentId: '2345',
                    paymentStatus: 'Pending',
                    totalCost: 500,
                    address: 'Chennai',
                    deliveryStatus: 'Pending',
                },
                {
                    userId: 1234,
                    products: [{ productId: savedProducts[0].id, quantity: 5 }],
                    paymentStatus: 'Confirmed',
                    deliveryStatus: 'Delivered',
                    paymentId: '1245',
                    totalCost: 500,
                    address: 'Chennai',
                },
            ]);
            const savedOrders = await db.select().from(orders);

            const response = await request(app)
                .get(`/api/v1/admin/order/${savedOrders[1].id}`)
                .set('Cookie', [dispatcherToken]);

            expect(response.status).toBe(404);
            expect(response.body.success).toBe(false);
            expect(response.body.error).toBe('Order not found');
        });
    });

    describe('DELETE /api/v1/admin/order/:id', () => {
        it('should delete order for superadmin', async () => {
            const savedProducts = await insertSampleProducts();
            await db.insert(orders).values([
                {
                    userId: 1234,
                    products: [
                        { productId: savedProducts[0].id, quantity: 5 },
                        { productId: savedProducts[1].id, quantity: 2 },
                    ],
                    paymentStatus: 'Confirmed',
                    paymentId: '1234',
                    totalCost: 700,
                    address: 'Kathmandu',
                    deliveryStatus: 'Pending',
                },
                {
                    userId: 1234,
                    products: [{ productId: savedProducts[0].id, quantity: 5 }],
                    paymentId: '2345',
                    paymentStatus: 'Pending',
                    totalCost: 500,
                    address: 'Chennai',
                    deliveryStatus: 'Pending',
                },
            ]);
            const savedOrders = await db.select().from(orders);

            const response = await request(app)
                .delete(`/api/v1/admin/order?id=${savedOrders[0].id}`)
                .set('Cookie', [superadminToken]);

            expect(response.status).toBe(200);
            expect(response.body.success).toBe(true);
            const ordersAfterDelete = await db.select().from(orders);
            expect(ordersAfterDelete.length).toBe(1);
        });

        it('should delete order for admin', async () => {
            const savedProducts = await insertSampleProducts();
            await db.insert(orders).values([
                {
                    userId: 1234,
                    products: [
                        { productId: savedProducts[0].id, quantity: 5 },
                        { productId: savedProducts[1].id, quantity: 2 },
                    ],
                    paymentStatus: 'Confirmed',
                    paymentId: '1234',
                    totalCost: 700,
                    address: 'Kathmandu',
                    deliveryStatus: 'Pending',
                },
                {
                    userId: 1234,
                    products: [{ productId: savedProducts[0].id, quantity: 5 }],
                    paymentId: '2345',
                    paymentStatus: 'Pending',
                    totalCost: 500,
                    address: 'Chennai',
                    deliveryStatus: 'Pending',
                },
            ]);
            const savedOrders = await db.select().from(orders);

            const response = await request(app)
                .delete(`/api/v1/admin/order?id=${savedOrders[0].id}`)
                .set('Cookie', [adminToken]);

            expect(response.status).toBe(200);
            expect(response.body.success).toBe(true);
            const ordersAfterDelete = await db.select().from(orders);
            expect(ordersAfterDelete.length).toBe(1);
        });

        it('should throw error to delete order for vendor', async () => {
            const response = await request(app)
                .delete('/api/v1/admin/order?id=1234')
                .set('Cookie', [vendorToken]);

            expect(response.status).toBe(403);
            expect(response.body.success).toBe(false);
            expect(response.body.error).toBe('Forbidden');
        });

        it('should throw error to delete order for dispatcher', async () => {
            const response = await request(app)
                .delete('/api/v1/admin/order?id=1234')
                .set('Cookie', [dispatcherToken]);

            expect(response.status).toBe(403);
            expect(response.body.success).toBe(false);
            expect(response.body.error).toBe('Forbidden');
        });
    });

    describe('PATCH /api/v1/admin/order', () => {
        it('should update order for superadmin', async () => {
            const savedProducts = await insertSampleProducts();
            await db.insert(orders).values([
                {
                    userId: 1234,
                    products: [
                        { productId: savedProducts[0].id, quantity: 5 },
                        { productId: savedProducts[1].id, quantity: 2 },
                    ],
                    paymentStatus: 'Confirmed',
                    paymentId: '1234',
                    totalCost: 700,
                    address: 'Kathmandu',
                    deliveryStatus: 'Pending',
                },
                {
                    userId: 1234,
                    products: [{ productId: savedProducts[0].id, quantity: 5 }],
                    paymentId: '2345',
                    paymentStatus: 'Pending',
                    totalCost: 500,
                    address: 'Chennai',
                    deliveryStatus: 'Pending',
                },
            ]);
            const savedOrders = await db.select().from(orders);

            const response = await request(app)
                .patch('/api/v1/admin/order')
                .send({
                    order_id: savedOrders[0].id,
                    status: 'Delivered',
                })
                .set('Cookie', [superadminToken]);

            expect(response.status).toBe(200);
            expect(response.body.success).toBe(true);
            expect(response.body.message).toBe('Order updated successfully');
            const ordersAfterUpdate = await db.select().from(orders);
            expect(ordersAfterUpdate).toMatchObject([
                {
                    id: savedOrders[0].id,
                    userId: 1234,
                    products: [
                        { productId: savedProducts[0].id, quantity: 5 },
                        { productId: savedProducts[1].id, quantity: 2 },
                    ],
                    paymentStatus: 'Confirmed',
                    paymentId: '1234',
                    totalCost: 700,
                    address: 'Kathmandu',
                    deliveryStatus: 'Delivered',
                    createdAt: expect.any(Date),
                    updatedAt: expect.any(Date),
                },
                {
                    id: savedOrders[1].id,
                    userId: 1234,
                    products: [{ productId: savedProducts[0].id, quantity: 5 }],
                    paymentId: '2345',
                    paymentStatus: 'Pending',
                    totalCost: 500,
                    address: 'Chennai',
                    deliveryStatus: 'Pending',
                    createdAt: expect.any(Date),
                    updatedAt: expect.any(Date),
                },
            ]);
        });

        it('should update order for admin', async () => {
            const savedProducts = await insertSampleProducts();
            await db.insert(orders).values([
                {
                    userId: 1234,
                    products: [
                        { productId: savedProducts[0].id, quantity: 5 },
                        { productId: savedProducts[1].id, quantity: 2 },
                    ],
                    paymentStatus: 'Confirmed',
                    paymentId: '1234',
                    totalCost: 700,
                    address: 'Kathmandu',
                    deliveryStatus: 'Pending',
                },
                {
                    userId: 1234,
                    products: [{ productId: savedProducts[0].id, quantity: 5 }],
                    paymentId: '2345',
                    paymentStatus: 'Pending',
                    totalCost: 500,
                    address: 'Chennai',
                    deliveryStatus: 'Pending',
                },
            ]);
            const savedOrders = await db.select().from(orders);

            const response = await request(app)
                .patch('/api/v1/admin/order')
                .send({
                    order_id: savedOrders[0].id,
                    status: 'Delivered',
                })
                .set('Cookie', [adminToken]);

            expect(response.status).toBe(200);
            expect(response.body.success).toBe(true);
            expect(response.body.message).toBe('Order updated successfully');
            const ordersAfterUpdate = await db.select().from(orders);
            expect(ordersAfterUpdate).toMatchObject([
                {
                    id: savedOrders[0].id,
                    userId: 1234,
                    products: [
                        { productId: savedProducts[0].id, quantity: 5 },
                        { productId: savedProducts[1].id, quantity: 2 },
                    ],
                    paymentStatus: 'Confirmed',
                    paymentId: '1234',
                    totalCost: 700,
                    address: 'Kathmandu',
                    deliveryStatus: 'Delivered',
                    createdAt: expect.any(Date),
                    updatedAt: expect.any(Date),
                },
                {
                    id: savedOrders[1].id,
                    userId: 1234,
                    products: [{ productId: savedProducts[0].id, quantity: 5 }],
                    paymentId: '2345',
                    paymentStatus: 'Pending',
                    totalCost: 500,
                    address: 'Chennai',
                    deliveryStatus: 'Pending',
                    createdAt: expect.any(Date),
                    updatedAt: expect.any(Date),
                },
            ]);
        });

        it('should throw error to update order for vendor', async () => {
            const response = await request(app)
                .patch('/api/v1/admin/order')
                .set('Cookie', [vendorToken]);

            expect(response.status).toBe(403);
            expect(response.body.success).toBe(false);
            expect(response.body.error).toBe('Forbidden');
        });

        it('should update order for dispatcher', async () => {
            const savedProducts = await insertSampleProducts();
            await db.insert(orders).values([
                {
                    userId: 1234,
                    products: [
                        { productId: savedProducts[0].id, quantity: 5 },
                        { productId: savedProducts[1].id, quantity: 2 },
                    ],
                    paymentStatus: 'Confirmed',
                    paymentId: '1234',
                    totalCost: 700,
                    address: 'Kathmandu',
                    deliveryStatus: 'Pending',
                },
                {
                    userId: 1234,
                    products: [{ productId: savedProducts[0].id, quantity: 5 }],
                    paymentId: '2345',
                    paymentStatus: 'Pending',
                    totalCost: 500,
                    address: 'Chennai',
                    deliveryStatus: 'Pending',
                },
            ]);
            const savedOrders = await db.select().from(orders);

            const response = await request(app)
                .patch('/api/v1/admin/order')
                .send({
                    order_id: savedOrders[0].id,
                    status: 'Delivered',
                })
                .set('Cookie', [dispatcherToken]);

            expect(response.status).toBe(200);
            expect(response.body.success).toBe(true);
            expect(response.body.message).toBe('Order updated successfully');
            const ordersAfterUpdate = await db.select().from(orders);
            expect(ordersAfterUpdate).toMatchObject([
                {
                    id: savedOrders[0].id,
                    userId: 1234,
                    products: [
                        { productId: savedProducts[0].id, quantity: 5 },
                        { productId: savedProducts[1].id, quantity: 2 },
                    ],
                    paymentStatus: 'Confirmed',
                    paymentId: '1234',
                    totalCost: 700,
                    address: 'Kathmandu',
                    deliveryStatus: 'Delivered',
                    createdAt: expect.any(Date),
                    updatedAt: expect.any(Date),
                },
                {
                    id: savedOrders[1].id,
                    userId: 1234,
                    products: [{ productId: savedProducts[0].id, quantity: 5 }],
                    paymentId: '2345',
                    paymentStatus: 'Pending',
                    totalCost: 500,
                    address: 'Chennai',
                    deliveryStatus: 'Pending',
                    createdAt: expect.any(Date),
                    updatedAt: expect.any(Date),
                },
            ]);
        });

        it('should throw error to update order that is unpaid for dispatcher', async () => {
            const savedProducts = await insertSampleProducts();
            await db.insert(orders).values([
                {
                    userId: 1234,
                    products: [
                        { productId: savedProducts[0].id, quantity: 5 },
                        { productId: savedProducts[1].id, quantity: 2 },
                    ],
                    paymentStatus: 'Confirmed',
                    paymentId: '1234',
                    totalCost: 700,
                    address: 'Kathmandu',
                    deliveryStatus: 'Pending',
                },
                {
                    userId: 1234,
                    products: [{ productId: savedProducts[0].id, quantity: 5 }],
                    paymentId: '2345',
                    paymentStatus: 'Pending',
                    totalCost: 500,
                    address: 'Chennai',
                    deliveryStatus: 'Pending',
                },
            ]);
            const savedOrders = await db.select().from(orders);

            const response = await request(app)
                .patch('/api/v1/admin/order')
                .send({
                    order_id: savedOrders[1].id,
                    status: 'Delivered',
                })
                .set('Cookie', [dispatcherToken]);

            expect(response.status).toBe(400);
            expect(response.body.success).toBe(false);
            expect(response.body.error).toBe('Order has pending payment');
            const ordersAfterUpdate = await db.select().from(orders);
            expect(ordersAfterUpdate).toMatchObject([
                {
                    id: savedOrders[0].id,
                    userId: 1234,
                    products: [
                        { productId: savedProducts[0].id, quantity: 5 },
                        { productId: savedProducts[1].id, quantity: 2 },
                    ],
                    paymentStatus: 'Confirmed',
                    paymentId: '1234',
                    totalCost: 700,
                    address: 'Kathmandu',
                    deliveryStatus: 'Pending',
                    createdAt: expect.any(Date),
                    updatedAt: expect.any(Date),
                },
                {
                    id: savedOrders[1].id,
                    userId: 1234,
                    products: [{ productId: savedProducts[0].id, quantity: 5 }],
                    paymentId: '2345',
                    paymentStatus: 'Pending',
                    totalCost: 500,
                    address: 'Chennai',
                    deliveryStatus: 'Pending',
                    createdAt: expect.any(Date),
                    updatedAt: expect.any(Date),
                },
            ]);
        });
    });
});
