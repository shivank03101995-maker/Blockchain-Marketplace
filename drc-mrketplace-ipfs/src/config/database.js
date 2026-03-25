import mongoose from 'mongoose';
import logger from '../utils/logger.js';

export const connectDB = async () => {
  try {
    const conn = await mongoose.connect(process.env.MONGODB_URI);
    logger.info(`MongoDB Connected: ${conn.connection.host}`);
  } catch (error) {
    logger.error(`MongoDB connection error: ${error.message}`);
    process.exit(1);
  }
};

const productSchema = new mongoose.Schema({
  name: String,
  price: Number,
  imageCid: String,
  metadataCid: String,
});

export default mongoose.model("Product", productSchema);
