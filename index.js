import dotenv from 'dotenv';
dotenv.config();

import app from './app.js';
import { dbConnect } from './db/index.js';

const port = process.env.PORT || 3000;

app.listen(port, async () => {
    await dbConnect();
    console.log(`Server running on port: ${port}`);
});
