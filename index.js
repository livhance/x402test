require('dotenv').config();
const express = require('express');
const { paymentMiddleware } = require('x402-express');
const { facilitator } = require('@coinbase/x402');
const { ethers } = require('ethers');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json());

const provider = new ethers.JsonRpcProvider('https://mainnet.base.org');
const wallet = new ethers.Wallet(process.env.PRIVATE_KEY, provider);
const usdcAbi = [
  "function transferFrom(address from, address to, uint256 value) external returns (bool)"
];
const usdc = new ethers.Contract('0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913', usdcAbi, wallet);
const nftAbi = [
  "function mintWithUSDC(address to) external",
  "function nextTokenId() external view returns (uint256)",
  "function owner() external view returns (address)"
];
const contract = new ethers.Contract('0x37CfaA22a9105f5907D5A52b3e6BbAB97F392254', nftAbi, wallet);

// Sabit CID’ler (Pinata’dan aldığın)
const IMAGE_CID = 'bafkreibtbizlexm4d3ni5gdgynwlzq5u7lw6oe3m3pwr6yrqselag5stpq';
const METADATA_CID = 'bafkreid7px4fitxf77nbnyu4xgiqu76f7xvir2ctuwpbcb7nfjqbuaxfq4';

app.get('/', (req, res) => {
  res.send('x402 NFT Server çalışıyor! Mint için POST /mint-nft kullanın.');
});

app.post('/mint-nft', async (req, res, next) => {
  try {
    const ownerAddress = await contract.owner();
    paymentMiddleware(
      ownerAddress,
      {
        "POST /mint-nft": {
          price: "6.9",
          network: "base",
          currency: "USDC"
        }
      },
      facilitator
    )(req, res, async () => {
      const { userAddress } = req.body;
      console.log('Ödeme doğrulandı, mint başlıyor:', userAddress);

      try {
        // USDC transfer
        const usdcTx = await usdc.transferFrom(userAddress, ownerAddress, ethers.parseUnits('6.9', 6));
        await usdcTx.wait();
        console.log('USDC transferi tamam:', usdcTx.hash);

        // Mint
        const mintTx = await contract.mintWithUSDC(userAddress);
        const receipt = await mintTx.wait();
        const tokenId = (await contract.nextTokenId()) - 1n; // nextTokenId - 1 = minted tokenId
        console.log('Mint tamam:', mintTx.hash, 'TokenId:', tokenId.toString());

        res.json({
          success: true,
          tokenId: tokenId.toString(),
          txHash: mintTx.hash,
          explorerLink: `https://basescan.org/tx/${mintTx.hash}`,
          imageURL: `https://gateway.pinata.cloud/ipfs/${IMAGE_CID}`,
          metadataURL: `https://gateway.pinata.cloud/ipfs/${METADATA_CID}`
        });
      } catch (error) {
        console.error('Hata:', error.message);
        res.status(500).json({ error: error.message });
      }
    });
  } catch (error) {
    console.error('Owner alma hatası:', error.message);
    res.status(500).json({ error: error.message });
  }
});

app.listen(3000, () => console.log('Local x402 Server (v0.6.6 + Pinata static metadata) on http://localhost:3000'));
module.exports = app;