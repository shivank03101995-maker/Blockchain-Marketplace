import mongoose from "mongoose";

const productSchema = new mongoose.Schema({
  name: String,
  price: Number,
  imageCid: String,
  metadataCid: String,
});

export default mongoose.model("Product", productSchema);
