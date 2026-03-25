import { useEffect, useState } from "react";

const ProductDetails = ({ metadataCid }) => {
  const [product, setProduct] = useState(null);

  useEffect(() => {
    const fetchFromIPFS = async () => {
      const ipfsUrl = `http://localhost:8081/ipfs/${metadataCid}`;
      const res = await fetch(ipfsUrl);
      const data = await res.json();
      setProduct(data);
    };

    fetchFromIPFS();
  }, [metadataCid]);

  if (!product) return <p>Loading...</p>;

  return (
    <div>
      <h2>{product.name}</h2>
      <p>{product.description}</p>

      <img
        src={`http://localhost:8081/ipfs/${product.image.replace("ipfs://", "")}`}
        alt={product.name}
        width="300"
      />
    </div>
  );
};

export default ProductDetails;
