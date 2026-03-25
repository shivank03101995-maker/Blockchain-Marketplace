import express from "express";
import upload from "../middleware/upload.js";
import { uploadFile, uploadJSON } from "../services/ipfsService.js";
import Product from "../models/Product.js";

const router = express.Router();

router.post("/create", upload.single("image"), async (req, res) => {
  try {
    const imageCid = await uploadFile(req.file.path);

    const metadata = {
      name: req.body.name,
      description: req.body.description,
      image: `ipfs://${imageCid}`,
    };

    const metadataCid = await uploadJSON(metadata);

    const product = await Product.create({
      name: req.body.name,
      price: req.body.price,
      imageCid,
      metadataCid,
    });

    res.json({
      success: true,
      metadataCid,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
