import { eq, inArray } from 'drizzle-orm';
import { db } from '../../db/index.js';
import { admins } from '../../db/schema.js';
import { adminLogger } from '../../services/logger.js';

export const listAdmin = async (req, res, next) => {
    try {
        const { role } = req.admin;
        const allowedRoles =
            role === 'Admin'
                ? ['Vendor', 'Dispatcher']
                : ['Admin', 'Vendor', 'Dispatcher'];

        const adminList = await db
            .select({
                id: admins.id,
                name: admins.name,
                email: admins.email,
                role: admins.role,
            })
            .from(admins)
            .where(inArray(admins.role, allowedRoles));

        adminLogger.info('Admin list fetched successfully');
        res.status(200).json({ success: true, admins: adminList });
    } catch (err) {
        adminLogger.error(`Error while fetching admin list: ${err.message}`);
        next(err);
    }
};

export const getProfile = async (req, res, next) => {
    try {
        const id = Number(req.admin.admin_id);
        const [admin] = await db
            .select({
                id: admins.id,
                name: admins.name,
                email: admins.email,
                role: admins.role,
            })
            .from(admins)
            .where(eq(admins.id, id))
            .limit(1);

        adminLogger.info('Admin profile fetched successfully');
        res.status(200).json({ success: true, admin });
    } catch (err) {
        adminLogger.error(`Error while fetching admin profile: ${err.message}`);
        next(err);
    }
};
