import request from 'supertest';
import bcrypt from 'bcrypt';
import crypto from 'crypto';
import { eq } from 'drizzle-orm';
import app from '../app.js';
import dotenv from 'dotenv';
dotenv.config();
import { db, dbConnect, dbDisconnect } from '../db/index.js';
import { products, users, orders } from '../db/schema.js';

describe('Orders endpoints', () => {
    const password = 'P@ssw0rd';
    let savedUser = null;
    let cookie = null;

    beforeAll(async () => {
        await dbConnect();
        await db.delete(users);
        await db.delete(products);
        await db.delete(orders);
    });

    afterAll(async () => {
        await db.delete(users);
        await dbDisconnect();
    });

    afterEach(async () => {
        if (savedUser) {
            await db.update(users).set({ cart: [] }).where(eq(users.id, savedUser.id));
        }
        await db.delete(products);
        await db.delete(orders);
    });

    describe('GET /api/v1/order', () => {
        it('should login registered user', async () => {
            const salt = await bcrypt.genSalt();
            const hashedPassword = await bcrypt.hash(password, salt);
            const [result] = await db.insert(users).values({
                firstName: 'Ashish',
                lastName: 'Something',
                email: 'testing@gmail.com',
                password: hashedPassword,
                address: 'Kathmandu',
                cart: [],
            });
            const [user] = await db.select().from(users).where(eq(users.id, result.insertId));
            savedUser = user;

            const response = await request(app)
                .post('/api/v1/auth/login')
                .send({
                    email: savedUser.email,
                    password,
                })
                .set('Accept', 'application/json');

            expect(response.status).toBe(200);
            expect(response.body.success).toBe(true);
            expect(response.body.user).toMatchObject({
                email: savedUser.email,
                firstName: savedUser.firstName,
                lastName: savedUser.lastName,
                address: savedUser.address,
                cart: [],
                occupation: null,
            });

            cookie = response.headers['set-cookie'][0].split(';')[0];
        });

        it('should return all orders', async () => {
            const [p1Res] = await db.insert(products).values({
                name: 'Product 1',
                description: 'Description 1',
                cost: 10,
                imageUrl: 'https://example.com/image1.jpg',
                rating: 4.5,
                ratings: [
                    { userId: 1, value: 4 },
                    { userId: 2, value: 5 },
                ],
                quantity: 10,
                vendorId: 1234,
            });
            const [p2Res] = await db.insert(products).values({
                name: 'Product 2',
                description: 'Description 2',
                cost: 20,
                imageUrl: 'https://example.com/image2.jpg',
                rating: 3.5,
                ratings: [
                    { userId: 1, value: 3 },
                    { userId: 3, value: 4 },
                ],
                quantity: 10,
                vendorId: 1234,
            });
            const savedProduct1Id = p1Res.insertId;
            const savedProduct2Id = p2Res.insertId;

            await db.insert(orders).values([
                {
                    userId: savedUser.id,
                    products: [
                        { productId: savedProduct1Id, quantity: 1 },
                        { productId: savedProduct2Id, quantity: 2 },
                    ],
                    totalCost: 50,
                    paymentId: '1234',
                    paymentStatus: 'Confirmed',
                    address: savedUser.address,
                    deliveryStatus: 'Pending',
                },
                {
                    userId: savedUser.id,
                    products: [{ productId: savedProduct1Id, quantity: 1 }],
                    totalCost: 10,
                    paymentId: '2344',
                    paymentStatus: 'Pending',
                    address: savedUser.address,
                    deliveryStatus: 'Pending',
                },
                {
                    userId: 1234,
                    products: [{ productId: savedProduct1Id, quantity: 1 }],
                    totalCost: 10,
                    paymentId: '1345',
                    paymentStatus: 'Pending',
                    address: savedUser.address,
                    deliveryStatus: 'Pending',
                },
            ]);

            const response = await request(app)
                .get('/api/v1/order')
                .set('Cookie', cookie);

            expect(response.status).toBe(200);
            expect(response.body.success).toBe(true);
            expect(response.body.orders.length).toBe(2);
            expect(response.body.orders[0].products.length).toBe(1);
            expect(response.body.orders[0].products[0].product).toMatchObject({
                id: savedProduct1Id,
                name: 'Product 1',
                description: 'Description 1',
                cost: 10,
                imageUrl: 'https://example.com/image1.jpg',
            });
            expect(response.body.orders[0].products[0].quantity).toBe(1);
            expect(response.body.orders[0].paymentId).toBe('2344');
            expect(response.body.orders[0].paymentStatus).toBe('Pending');
            expect(response.body.orders[1].products.length).toBe(2);
            expect(response.body.orders[1].products[0].product).toMatchObject({
                id: savedProduct1Id,
                name: 'Product 1',
                description: 'Description 1',
                cost: 10,
                imageUrl: 'https://example.com/image1.jpg',
            });
            expect(response.body.orders[1].products[0].quantity).toBe(1);
            expect(response.body.orders[1].products[1].product).toMatchObject({
                id: savedProduct2Id,
                name: 'Product 2',
                description: 'Description 2',
                cost: 20,
                imageUrl: 'https://example.com/image2.jpg',
            });
            expect(response.body.orders[1].products[1].quantity).toBe(2);
            expect(response.body.orders[1].paymentId).toBe('1234');
            expect(response.body.orders[1].paymentStatus).toBe('Confirmed');
        });
    });

    describe('GET /api/v1/order/:id', () => {
        it('should return one order', async () => {
            const [p1Res] = await db.insert(products).values({
                name: 'Product 1',
                description: 'Description 1',
                cost: 10,
                imageUrl: 'https://example.com/image1.jpg',
                rating: 4.5,
                ratings: [
                    { userId: 1, value: 4 },
                    { userId: 2, value: 5 },
                ],
                quantity: 10,
                vendorId: 1234,
            });
            const [p2Res] = await db.insert(products).values({
                name: 'Product 2',
                description: 'Description 2',
                cost: 20,
                imageUrl: 'https://example.com/image2.jpg',
                rating: 3.5,
                ratings: [
                    { userId: 1, value: 3 },
                    { userId: 3, value: 4 },
                ],
                quantity: 10,
                vendorId: 1234,
            });
            const savedProduct1Id = p1Res.insertId;
            const savedProduct2Id = p2Res.insertId;

            const [o1Res] = await db.insert(orders).values({
                userId: savedUser.id,
                products: [
                    { productId: savedProduct1Id, quantity: 1 },
                    { productId: savedProduct2Id, quantity: 2 },
                ],
                totalCost: 50,
                paymentId: '1234',
                paymentStatus: 'Confirmed',
                address: savedUser.address,
                deliveryStatus: 'Pending',
            });
            await db.insert(orders).values({
                userId: savedUser.id,
                products: [{ productId: savedProduct1Id, quantity: 1 }],
                totalCost: 10,
                paymentId: '2344',
                paymentStatus: 'Pending',
                address: savedUser.address,
                deliveryStatus: 'Pending',
            });

            const response = await request(app)
                .get(`/api/v1/order/${o1Res.insertId}`)
                .set('Cookie', cookie);

            expect(response.status).toBe(200);
            expect(response.body.success).toBe(true);
            expect(response.body.order.paymentId).toBe('1234');
            expect(response.body.order.paymentStatus).toBe('Confirmed');
            expect(response.body.order.totalCost).toBe(50);
            expect(response.body.order.deliveryStatus).toBe('Pending');
            expect(response.body.order.products.length).toBe(2);
            expect(response.body.order.products[0].product).toMatchObject({
                id: savedProduct1Id,
                name: 'Product 1',
                description: 'Description 1',
                cost: 10,
                imageUrl: 'https://example.com/image1.jpg',
            });
            expect(response.body.order.products[0].quantity).toBe(1);
            expect(response.body.order.products[1].product).toMatchObject({
                id: savedProduct2Id,
                name: 'Product 2',
                description: 'Description 2',
                cost: 20,
                imageUrl: 'https://example.com/image2.jpg',
            });
            expect(response.body.order.products[1].quantity).toBe(2);
        });

        it('should throw error for access other user order', async () => {
            const [p1Res] = await db.insert(products).values({
                name: 'Product 1',
                description: 'Description 1',
                cost: 10,
                imageUrl: 'https://example.com/image1.jpg',
                rating: 4.5,
                ratings: [
                    { userId: 1, value: 4 },
                    { userId: 2, value: 5 },
                ],
                quantity: 10,
                vendorId: 1234,
            });
            const savedProduct1Id = p1Res.insertId;

            await db.insert(orders).values({
                userId: savedUser.id,
                products: [{ productId: savedProduct1Id, quantity: 1 }],
                totalCost: 10,
                paymentId: '1234',
                paymentStatus: 'Confirmed',
                address: savedUser.address,
                deliveryStatus: 'Pending',
            });
            const [o2Res] = await db.insert(orders).values({
                userId: 1234,
                products: [{ productId: savedProduct1Id, quantity: 1 }],
                totalCost: 10,
                paymentId: '2344',
                paymentStatus: 'Pending',
                address: savedUser.address,
                deliveryStatus: 'Pending',
            });

            const response = await request(app)
                .get(`/api/v1/order/${o2Res.insertId}`)
                .set('Cookie', cookie);

            expect(response.status).toBe(404);
            expect(response.body.success).toBe(true);
            expect(response.body.error).toBe('User not authorized to view this order');
        });
    });

    describe('POST /api/v1/order/checkout/product', () => {
        it('should create order for product', async () => {
            const [p1Res] = await db.insert(products).values({
                name: 'Product 1',
                description: 'Description 1',
                cost: 10,
                imageUrl: 'https://example.com/image1.jpg',
                rating: 4.5,
                ratings: [
                    { userId: 1, value: 4 },
                    { userId: 2, value: 5 },
                ],
                quantity: 10,
                vendorId: 1234,
            });
            const savedProduct1Id = p1Res.insertId;

            const response = await request(app)
                .post(`/api/v1/order/checkout/product?id=${savedProduct1Id}`)
                .set('Cookie', cookie);

            expect(response.status).toBe(200);
            expect(response.body.success).toBe(true);
            expect(response.body.order).toMatchObject({
                entity: 'order',
                amount: 1000,
                amount_paid: 0,
                amount_due: 1000,
                currency: 'INR',
                receipt: null,
                offer_id: null,
                status: 'created',
                attempts: 0,
                notes: [],
            });
            const userOrders = await db
                .select()
                .from(orders)
                .where(eq(orders.userId, savedUser.id));
            expect(userOrders.length).toBe(1);
            expect(userOrders[0].products.length).toBe(1);
            expect(userOrders[0].products[0].productId).toBe(savedProduct1Id);
            expect(userOrders[0].products[0].quantity).toBe(1);
            expect(userOrders[0].paymentId).toBe(response.body.order.id);
            expect(userOrders[0].paymentStatus).toBe('Pending');
            expect(userOrders[0].deliveryStatus).toBe('Pending');
        });

        it('should throw error for invalid product id', async () => {
            await db.insert(products).values({
                name: 'Product 1',
                description: 'Description 1',
                cost: 10,
                imageUrl: 'https://example.com/image1.jpg',
                rating: 4.5,
                ratings: [
                    { userId: 1, value: 4 },
                    { userId: 2, value: 5 },
                ],
                quantity: 10,
                vendorId: 1234,
            });

            const response = await request(app)
                .post('/api/v1/order/checkout/product?id=999999')
                .set('Cookie', cookie);

            expect(response.status).toBe(404);
            expect(response.body.success).toBe(true);
            expect(response.body.error).toBe('Product not found');
        });
    });

    describe('POST /api/v1/order/checkout/cart', () => {
        it('should create order for user cart', async () => {
            const [p1Res] = await db.insert(products).values({
                name: 'Product 1',
                description: 'Description 1',
                cost: 10,
                imageUrl: 'https://example.com/image1.jpg',
                rating: 4.5,
                ratings: [
                    { userId: 1, value: 4 },
                    { userId: 2, value: 5 },
                ],
                quantity: 10,
                vendorId: 1234,
            });
            const [p2Res] = await db.insert(products).values({
                name: 'Product 2',
                description: 'Description 2',
                cost: 20,
                imageUrl: 'https://example.com/image2.jpg',
                rating: 3.5,
                ratings: [
                    { userId: 1, value: 3 },
                    { userId: 3, value: 4 },
                ],
                quantity: 20,
                vendorId: 1234,
            });
            const savedProduct1Id = p1Res.insertId;
            const savedProduct2Id = p2Res.insertId;

            await db
                .update(users)
                .set({
                    cart: [
                        { productId: savedProduct1Id, quantity: 1 },
                        { productId: savedProduct2Id, quantity: 2 },
                    ],
                })
                .where(eq(users.id, savedUser.id));

            const response = await request(app)
                .post('/api/v1/order/checkout/cart')
                .set('Cookie', cookie);

            expect(response.status).toBe(200);
            expect(response.body.success).toBe(true);
            expect(response.body.order).toMatchObject({
                entity: 'order',
                amount: 5000,
                amount_paid: 0,
                amount_due: 5000,
                currency: 'INR',
                receipt: null,
                offer_id: null,
                status: 'created',
                attempts: 0,
                notes: [],
            });
            const userOrders = await db
                .select()
                .from(orders)
                .where(eq(orders.userId, savedUser.id));
            expect(userOrders.length).toBe(1);
            expect(userOrders[0].products.length).toBe(2);
            expect(userOrders[0].products[0].productId).toBe(savedProduct1Id);
            expect(userOrders[0].products[0].quantity).toBe(1);
            expect(userOrders[0].products[1].productId).toBe(savedProduct2Id);
            expect(userOrders[0].products[1].quantity).toBe(2);
            expect(userOrders[0].paymentId).toBe(response.body.order.id);
            expect(userOrders[0].paymentStatus).toBe('Pending');
            expect(userOrders[0].deliveryStatus).toBe('Pending');
        });

        it('should throw error for cart empty', async () => {
            const response = await request(app)
                .post('/api/v1/order/checkout/cart')
                .set('Cookie', cookie);

            expect(response.status).toBe(400);
            expect(response.body.success).toBe(true);
            expect(response.body.error).toBe('Cart is empty');
        });
    });

    describe('POST /api/v1/order/verify', () => {
        it('should verify order payment', async () => {
            const [p1Res] = await db.insert(products).values({
                name: 'Product 1',
                description: 'Description 1',
                cost: 10,
                imageUrl: 'https://example.com/image1.jpg',
                rating: 4.5,
                ratings: [
                    { userId: 1, value: 4 },
                    { userId: 2, value: 5 },
                ],
                quantity: 10,
                vendorId: 1234,
            });
            const [p2Res] = await db.insert(products).values({
                name: 'Product 2',
                description: 'Description 2',
                cost: 20,
                imageUrl: 'https://example.com/image2.jpg',
                rating: 3.5,
                ratings: [
                    { userId: 1, value: 3 },
                    { userId: 3, value: 4 },
                ],
                quantity: 10,
                vendorId: 1234,
            });
            const savedProduct1Id = p1Res.insertId;
            const savedProduct2Id = p2Res.insertId;

            const [o1Res] = await db.insert(orders).values({
                userId: savedUser.id,
                products: [
                    { productId: savedProduct1Id, quantity: 1 },
                    { productId: savedProduct2Id, quantity: 2 },
                ],
                totalCost: 50,
                paymentId: '1234',
                paymentStatus: 'Pending',
                address: savedUser.address,
                deliveryStatus: 'Pending',
            });
            const [savedOrder1] = await db
                .select()
                .from(orders)
                .where(eq(orders.id, o1Res.insertId));

            const body = savedOrder1.paymentId + '|' + '181738901';
            const expectedSignature = crypto
                .createHmac('sha256', process.env.RAZORPAY_API_SECRET)
                .update(body.toString())
                .digest('hex');

            const response = await request(app)
                .post('/api/v1/order/verify')
                .send({
                    razorpay_order_id: savedOrder1.paymentId,
                    razorpay_payment_id: '181738901',
                    razorpay_signature: expectedSignature,
                })
                .set('Accept', 'application/x-www-form-urlencoded')
                .set('Cookie', cookie);

            expect(response.status).toBe(302);
            expect(response.headers.location).toBe(
                `http://localhost:3000/paymentsuccess?reference=${savedOrder1.id}`
            );
            const userOrders = await db
                .select()
                .from(orders)
                .where(eq(orders.userId, savedUser.id));
            expect(userOrders.length).toBe(1);
            expect(userOrders[0].products.length).toBe(2);
            expect(userOrders[0].products[0].productId).toBe(savedProduct1Id);
            expect(userOrders[0].products[0].quantity).toBe(1);
            expect(userOrders[0].products[1].productId).toBe(savedProduct2Id);
            expect(userOrders[0].products[1].quantity).toBe(2);
            expect(userOrders[0].paymentStatus).toBe('Confirmed');
            expect(userOrders[0].deliveryStatus).toBe('Pending');
        });

        it('should throw error for invalid order payment', async () => {
            const [p1Res] = await db.insert(products).values({
                name: 'Product 1',
                description: 'Description 1',
                cost: 10,
                imageUrl: 'https://example.com/image1.jpg',
                rating: 4.5,
                ratings: [
                    { userId: 1, value: 4 },
                    { userId: 2, value: 5 },
                ],
                quantity: 10,
                vendorId: 1234,
            });
            const [p2Res] = await db.insert(products).values({
                name: 'Product 2',
                description: 'Description 2',
                cost: 20,
                imageUrl: 'https://example.com/image2.jpg',
                rating: 3.5,
                ratings: [
                    { userId: 1, value: 3 },
                    { userId: 3, value: 4 },
                ],
                quantity: 10,
                vendorId: 1234,
            });
            const savedProduct1Id = p1Res.insertId;
            const savedProduct2Id = p2Res.insertId;

            const [o1Res] = await db.insert(orders).values({
                userId: savedUser.id,
                products: [
                    { productId: savedProduct1Id, quantity: 1 },
                    { productId: savedProduct2Id, quantity: 2 },
                ],
                totalCost: 50,
                paymentId: '1234',
                paymentStatus: 'Pending',
                address: savedUser.address,
                deliveryStatus: 'Pending',
            });
            const [savedOrder1] = await db
                .select()
                .from(orders)
                .where(eq(orders.id, o1Res.insertId));

            const body = savedOrder1.paymentId + '|' + '181738901';
            const expectedSignature = crypto
                .createHmac('sha256', process.env.RAZORPAY_API_SECRET)
                .update(body.toString())
                .digest('hex');

            const response = await request(app)
                .post('/api/v1/order/verify')
                .send({
                    razorpay_order_id: savedOrder1.paymentId,
                    razorpay_payment_id: '167627874',
                    razorpay_signature: expectedSignature,
                })
                .set('Accept', 'application/x-www-form-urlencoded')
                .set('Cookie', cookie);

            expect(response.status).toBe(302);
            expect(response.headers.location).toBe(
                `http://localhost:3000/paymentfailure?reference=${savedOrder1.id}`
            );
            const userOrders = await db
                .select()
                .from(orders)
                .where(eq(orders.userId, savedUser.id));
            expect(userOrders.length).toBe(1);
            expect(userOrders[0].products.length).toBe(2);
            expect(userOrders[0].products[0].productId).toBe(savedProduct1Id);
            expect(userOrders[0].products[0].quantity).toBe(1);
            expect(userOrders[0].products[1].productId).toBe(savedProduct2Id);
            expect(userOrders[0].products[1].quantity).toBe(2);
            expect(userOrders[0].paymentStatus).toBe('Pending');
            expect(userOrders[0].deliveryStatus).toBe('Pending');
        });
    });
});
