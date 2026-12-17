import { eq } from 'drizzle-orm';
import { db } from '../../db/index.js';
import { users } from '../../db/schema.js';
import { adminLogger } from '../../services/logger.js';
import { createAPIError } from '../../utils/APIError.js';

const getUserSelectFields = (role) => {
    if (role === 'Dispatcher') {
        return {
            id: users.id,
            firstName: users.firstName,
            lastName: users.lastName,
            address: users.address,
        };
    }

    return {
        id: users.id,
        firstName: users.firstName,
        lastName: users.lastName,
        email: users.email,
        cart: users.cart,
        address: users.address,
        occupation: users.occupation,
        createdAt: users.createdAt,
        updatedAt: users.updatedAt,
    };
};

export const getUsers = async (req, res, next) => {
    try {
        const userList = await db
            .select(getUserSelectFields(req.admin.role))
            .from(users);

        adminLogger.info('Users fetched');
        res.status(200).json({
            success: true,
            users: userList,
        });
    } catch (error) {
        adminLogger.error(`Error while fetching users: ${error.message}`);
        next(error);
    }
};

export const getUser = async (req, res, next) => {
    try {
        const userId = Number(req.params.id);
        if (!Number.isInteger(userId) || userId <= 0) {
            adminLogger.error(`User ${req.params.id} not found`);
            return next(createAPIError(404, true, 'User not found'));
        }

        const [user] = await db
            .select(getUserSelectFields(req.admin.role))
            .from(users)
            .where(eq(users.id, userId))
            .limit(1);

        if (!user) {
            adminLogger.error(`User ${req.params.id} not found`);
            return next(createAPIError(404, true, 'User not found'));
        }

        adminLogger.info(`User ${req.params.id} fetched`);
        res.status(200).json({
            success: true,
            user,
        });
    } catch (error) {
        adminLogger.error(`Error while fetching user ${req.params.id}: ${error.message}`);
        next(error);
    }
};

export const deleteUser = async (req, res, next) => {
    try {
        const userId = Number(req.query.id);
        if (!Number.isInteger(userId) || userId <= 0) {
            adminLogger.error(`User ${req.query.id} not found`);
            return next(createAPIError(404, true, 'User not found'));
        }

        const [result] = await db.delete(users).where(eq(users.id, userId));
        if (!result.affectedRows) {
            adminLogger.error(`User ${req.query.id} not found`);
            return next(createAPIError(404, true, 'User not found'));
        }

        adminLogger.info(`User ${req.query.id} deleted`);
        res.status(200).json({
            success: true,
            message: 'User deleted',
        });
    } catch (error) {
        adminLogger.error(`Error while deleting user ${req.query.id}: ${error.message}`);
        next(error);
    }
};
