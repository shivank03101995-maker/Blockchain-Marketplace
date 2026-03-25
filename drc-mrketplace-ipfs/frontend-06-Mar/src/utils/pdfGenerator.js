import jsPDF from 'jspdf';
import QRCode from 'qrcode';

/**
 * Generate PDF certificate from certificate data
 * @param {Object} certificateData - Certificate data object
 * @param {string} certificateData.type - Type of certificate ('Transfer Certificate' or 'DRC Certificate')
 * @param {string} certificateData.drcId - DRC ID
 * @param {string} certificateData.certificateId - Certificate ID (for transfer certificates)
 * @param {string} certificateData.zone - Zone information
 * @param {number} certificateData.area - Area in sq.m
 * @param {number} certificateData.fsi - FSI value
 * @param {string} certificateData.location - Location
 * @param {string} certificateData.status - Status
 * @param {string} certificateData.ipfsHash - IPFS hash
 * @param {string} certificateData.verificationUrl - IPFS gateway URL (optional)
 * @param {string} certificateData.blockchainTxId - Blockchain transaction ID
 * @param {Object} certificateData.transferCertificate - Transfer certificate details (optional)
 * @param {number} certificateData.purchasePrice - Purchase amount (optional)
 * @param {Object} certificateData.previousOwner - Previous owner details (optional)
 * @param {Object} certificateData.currentOwner - Current owner details (optional)
 * @param {Date} certificateData.createdAt - Creation date
 * @param {Object} certificateData.ipfsMetadata - Metadata fetched from IPFS (optional)
 */
export const generateCertificatePDF = async (certificateData) => {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  const marginX = 10;
  const marginY = 10;
  const contentWidth = pageWidth - (marginX * 2);
  let y = marginY;

  const safeText = (v) => (v === undefined || v === null || v === '' ? 'N/A' : String(v));

  const formatINR = (amount) => {
    if (typeof amount === 'number' && !Number.isNaN(amount)) {
      return `${amount.toLocaleString('en-IN') + 'Lakhs'}`;
    }
    return safeText(amount);
  };

  const ensureSpace = (needed) => {
    if (y + needed <= pageHeight - 18) return;
    doc.addPage();
    y = marginY;
  };

  const set = (size, style = 'normal') => {
    doc.setFont('times', style);
    doc.setFontSize(size);
  };

  const textWrap = (txt, x, yPos, maxW) => {
    const lines = doc.splitTextToSize(txt, maxW);
    doc.text(lines, x, yPos);
    return lines.length;
  };

  const labelValueRow = (label, value) => {
    const labelW = 40;
    set(10, 'bold');
    doc.text(label, marginX + 2, y);
    set(10, 'normal');
    const lines = doc.splitTextToSize(safeText(value), contentWidth - labelW - 4);
    doc.text(lines, marginX + labelW, y);
    y += Math.max(6, lines.length * 5);
  };

  const drawBoxTitle = (title) => {
    ensureSpace(14);
    doc.setDrawColor(0);
    doc.setLineWidth(0.3);
    doc.rect(marginX, y - 4, contentWidth, 10);
    set(11, 'bold');
    doc.text(title, marginX + 2, y + 2);
    y += 12;
  };

  // ---------- Header (match Image 1 style with colored background) ----------
  // Outer border for entire page
  doc.setDrawColor(0);
  doc.setLineWidth(0.6);
  doc.rect(marginX, marginY, contentWidth, pageHeight - (marginY * 2));

  // Colored header section (blue/gray background)
  const headerHeight = 38;
  doc.setFillColor(59, 89, 152); // Dark blue color for header
  doc.setDrawColor(59, 89, 152);
  doc.rect(marginX, marginY, contentWidth, headerHeight, 'F');

  // White text on colored background
  doc.setTextColor(255, 255, 255);

  // Calculate vertical center of header
  const headerCenterY = y + (headerHeight / 2);
  
  // Logo positioned at left side of header
  const emblemR = 6;
  const emblemLeftX = marginX + 8; // Position logo on left side
  const emblemCY = headerCenterY; // Vertically centered
  
  // Draw logo on left side
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(255, 255, 255);
  doc.setLineWidth(0.5);
  doc.circle(emblemLeftX, emblemCY, emblemR, 'FD');
  doc.setTextColor(59, 89, 152);
  set(8, 'bold');
  doc.text('MCN', emblemLeftX, emblemCY + 1.5, { align: 'center' });
  doc.setTextColor(255, 255, 255);
  
  // Center the text block horizontally and vertically (without logo in between)
  const centerX = pageWidth / 2;
  
  // Calculate text widths for centering
  set(14, 'bold');
  const mainText = 'Municipal Corporation Of Noida';
  const mainTextWidth = doc.getTextWidth(mainText);
  const mainTextX = centerX - (mainTextWidth / 2);
  
  // Vertical positioning - center the text block in header
  const topLineY = headerCenterY - 4; // Top line slightly above center
  const bottomLineY = headerCenterY + 4; // Bottom line slightly below center
  
  // Draw main text (centered, without logo in between)
  doc.text(mainText, mainTextX, topLineY);

  // Sub header line (addresses) - also centered
  set(9, 'normal');
  const addressText = 'Sector 62, Noida - 201309';
  const addressTextWidth = doc.getTextWidth(addressText);
  const addressTextX = centerX - (addressTextWidth / 2);
  
  doc.text(addressText, addressTextX, bottomLineY);

  // QR code positioned at right, vertically centered in header
  const qrSize = 22;
  const qrSpacing = 8; // Space between QR and center text
  const qrX = marginX + contentWidth - qrSize - 4; // Start from right
  
  // Calculate QR position based on actual centered text block width
  const qrLeftEdge = mainTextX + mainTextWidth + qrSpacing;
  const finalQrX = Math.max(qrLeftEdge, qrX - 13); // Shift left to ensure spacing and keep bottom text inside
  
  // QR code vertically centered
  const qrY = headerCenterY - (qrSize / 2);
  
  // Generate QR code
  try {
    const qrPayload = certificateData.verificationUrl
      ? certificateData.verificationUrl
      : JSON.stringify({
          drcId: certificateData.drcId,
          certificateId: certificateData.certificateId,
          ipfsHash: certificateData.ipfsHash,
          blockchainTxId: certificateData.blockchainTxId,
        });
    const qrDataUrl = await QRCode.toDataURL(qrPayload, { margin: 1, width: 256, color: { dark: '#000000', light: '#FFFFFF' } });
    doc.addImage(qrDataUrl, 'PNG', finalQrX, qrY, qrSize, qrSize);
    
    // Bottom text for QR - ensure it stays within header boundary
    const bottomTextY = qrY + qrSize + 3;
    if (bottomTextY < marginY + headerHeight - 2) { // Check if within header
      doc.setFontSize(7);
      doc.setFont('times', 'normal');
      doc.text('Details are vrefied by Blockchain', finalQrX + (qrSize / 2), bottomTextY, { align: 'center' });
    }
  } catch (e) {
    // QR is best-effort; ignore if generation fails
  }

  // Reset text color to black for rest of document
  doc.setTextColor(0, 0, 0);

  y += headerHeight + 5;
  doc.setLineWidth(0.3);
  doc.setDrawColor(0);
  doc.line(marginX, y, marginX + contentWidth, y);
  y += 10;

  // Title (centered, below header)
  set(22, 'bold');
  doc.text('Development Right Certificate', pageWidth / 2, y, { align: 'center' });
  y += 10;

  // DRC number row (match Image 1)
  set(11, 'bold');
  doc.text(`DRC No. : ${safeText(certificateData.drcId)}`, pageWidth / 2, y, { align: 'center' });
  y += 10;

  // Intro / issuer lines (keep short and formal, no clickable link)
  set(10, 'normal');
  const statement =
    'This certificate is issued digitally. This is a computer-generated certificate and does not require a physical signature. ' +
    'For verification, scan the QR code above.';
  ensureSpace(20);
  textWrap(statement, marginX + 2, y, contentWidth - 4);
  y += 14;

  // ---------- Details blocks ----------
  // Parties + Amount
  drawBoxTitle('Holder / Transfer Details');
  const prev = certificateData.previousOwner;
  const curr = certificateData.currentOwner;
  const amount =
    (typeof certificateData.purchasePrice === 'number' ? certificateData.purchasePrice : undefined) ??
    (typeof certificateData.ipfsMetadata?.amount === 'number' ? certificateData.ipfsMetadata.amount : undefined);

  if (prev || certificateData.ipfsMetadata?.previousOwner) {
    const prevLine =
      prev?.name || prev?.email
        ? `${prev?.name || 'Unknown'}`
        : safeText(prev?.id || certificateData.ipfsMetadata?.previousOwner);
    labelValueRow('Previous Owner', prevLine);
  } else {
    labelValueRow('Previous Owner', 'N/A');
  }

  const currLine =
    curr?.name || curr?.email
      ? `${curr?.name || 'Unknown'}`
      : safeText(curr?.id || certificateData.ipfsMetadata?.newOwner || 'N/A');
  labelValueRow('Current Owner', currLine);
  labelValueRow('Amount', formatINR(amount));

  // Property details (as a structured section like the sample)
  drawBoxTitle('Location & Property Details');
  labelValueRow('Location', safeText(certificateData.location));
  labelValueRow('Zone', safeText(certificateData.zone));
  labelValueRow('Area', `${safeText(certificateData.area)} sq.m`);
  labelValueRow('FSI Credit', safeText(certificateData.fsi));

  // Issuance metadata from IPFS (project/issuer/issuedAt/description)
  drawBoxTitle('Issuance Details');
  labelValueRow('Issuer', safeText(certificateData.ipfsMetadata?.issuer || 'MPSEDC'));
  //labelValueRow('Project ID', safeText(certificateData.ipfsMetadata?.projectId));
  labelValueRow('Issued At', safeText(certificateData.ipfsMetadata?.issuedAt || certificateData.createdAt));
  labelValueRow('Status', safeText(certificateData.ipfsMetadata?.status || certificateData.status));
  labelValueRow('Description', safeText(certificateData.ipfsMetadata?.description));

  // Transfer certificate details (if present)
  if (certificateData.transferCertificate || certificateData.ipfsMetadata?.transferDate) {
    drawBoxTitle('Transfer Certificate Details');
    labelValueRow('Transfer Date', safeText(certificateData.ipfsMetadata?.transferDate || certificateData.transferCertificate?.generatedAt));
    labelValueRow('Generated By', safeText(certificateData.transferCertificate?.generatedBy?.name || certificateData.transferCertificate?.generatedBy?.email));
    //labelValueRow('Certificate TX ID', safeText(certificateData.transferCertificate?.certificateTxId));
  }

  // Do NOT print Blockchain/IPFS hashes on the PDF (requested).

  // ---------- Signature area (like sample) ----------
  ensureSpace(40);
  y += 6;
  doc.setLineWidth(0.2);
  const sigTop = y;
  const sigW = (contentWidth - 6) / 2;
  doc.rect(marginX, sigTop, sigW, 26);
  doc.rect(marginX + sigW + 6, sigTop, sigW, 26);

  set(10, 'bold');
  doc.text('Municipal Commissioner', marginX + 2, sigTop + 6);
  set(9, 'normal');
  doc.text('Municipal Corporation of Noida', marginX + 2, sigTop + 12);
  doc.text(`Date: ${new Date().toLocaleDateString()}`, marginX + 2, sigTop + 20);

  set(10, 'bold');
  doc.text('Chief Engineer, DP', marginX + sigW + 8, sigTop + 6);
  set(9, 'normal');
  doc.text('Municipal Corporation of Noida', marginX + sigW + 8, sigTop + 12);
  doc.text('Digitally generated certificate', marginX + sigW + 8, sigTop + 18);

  y = sigTop + 34;

  // Footer
  doc.setLineWidth(0.2);
  doc.line(marginX, pageHeight - 18, marginX + contentWidth, pageHeight - 18);
  set(10, 'normal');
  doc.text(`Generated on ${new Date().toLocaleString()}`, pageWidth / 2, pageHeight - 12, { align: 'center' });
  doc.text('Page 1 of 1', pageWidth / 2, pageHeight - 7, { align: 'center' });

  const filename = certificateData.certificateId
    ? `DRC_Certificate_${certificateData.certificateId}.pdf`
    : `DRC_Certificate_${certificateData.drcId}.pdf`;
  doc.save(filename);
};
