import React, { useState, useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import { QRCodeSVG } from "qrcode.react";
import { collection, query, where, onSnapshot } from "firebase/firestore";
import { db } from "../../../firebase";
import { useAuth } from "../Security/AuthContext";
import {
    FaArrowLeft,
    FaArrowRight,
    FaPrint,
    FaCheckSquare,
    FaSquare,
    FaEye,
    FaDownload,
    FaTimes
} from "react-icons/fa";

// ---- CARD DIMENSIONS ----
const CARD_WIDTH = "3.55in";
const CARD_HEIGHT = "2.25in";
const GAP_BETWEEN_CARDS = "0.35in";
const CARDS_PER_ROW = 2;
const ROWS_PER_PAGE = 4;
const CARDS_PER_BROWSER_PAGE = CARDS_PER_ROW * ROWS_PER_PAGE;

// ---- HELPER FUNCTIONS ----
const formatClassName = (className) => {
    if (!className) return "";
    return className.trim().slice(0, 3);
};

const loadImage = (url) => {
    return new Promise((resolve) => {
        if (!url) {
            resolve(null);
            return;
        }

        const img = new Image();
        img.crossOrigin = "anonymous";
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = url;
    });
};

const loadSvgAsImage = (svgElement, size = 300) => {
    return new Promise((resolve) => {
        if (!svgElement) {
            resolve(null);
            return;
        }

        const serializer = new XMLSerializer();
        const svgString = serializer.serializeToString(svgElement);
        const svgBlob = new Blob([svgString], {
            type: "image/svg+xml;charset=utf-8"
        });
        const url = URL.createObjectURL(svgBlob);

        const img = new Image();
        img.onload = () => {
            URL.revokeObjectURL(url);
            resolve(img);
        };
        img.onerror = () => {
            URL.revokeObjectURL(url);
            resolve(null);
        };
        img.width = size;
        img.height = size;
        img.src = url;
    });
};

const drawRoundedRect = (ctx, x, y, width, height, radius) => {
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + width - radius, y);
    ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
    ctx.lineTo(x + width, y + height - radius);
    ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
    ctx.lineTo(x + radius, y + height);
    ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
};

const drawCoverImage = (ctx, img, x, y, w, h) => {
    const imgRatio = img.naturalWidth / img.naturalHeight;
    const boxRatio = w / h;
    let sx = 0,
        sy = 0,
        sw = img.naturalWidth,
        sh = img.naturalHeight;

    if (imgRatio > boxRatio) {
        sw = img.naturalHeight * boxRatio;
        sx = (img.naturalWidth - sw) / 2;
    } else {
        sh = img.naturalWidth / boxRatio;
        sy = (img.naturalHeight - sh) / 2;
    }

    ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
};

const wrapTextLines = (ctx, text, maxWidth) => {
    const words = (text || "").split(/\s+/);
    const lines = [];
    let currentLine = "";

    words.forEach((word) => {
        const testLine = currentLine ? `${currentLine} ${word}` : word;
        if (ctx.measureText(testLine).width <= maxWidth) {
            currentLine = testLine;
        } else {
            if (currentLine) lines.push(currentLine);
            currentLine = word;
        }
    });

    if (currentLine) lines.push(currentLine);
    return lines;
};

const PupilIDCard = () => {
    const location = useLocation();
    const modalPreviewRef = useRef(null);

    const {
        schoolId,
        schoolName,
        schoolLogoUrl,
        schoolAddress,
        schoolMotto,
        schoolContact,
    } = location.state || {};
    const { user } = useAuth();
    const currentSchoolId = schoolId || user?.schoolId || "";

    const [pupils, setPupils] = useState([]);
    const [selectedClass, setSelectedClass] = useState("All");
    const [selectedAcademicYear, setSelectedAcademicYear] = useState("All");
    const [currentPage, setCurrentPage] = useState(1);
    const [selectedPupilIds, setSelectedPupilIds] = useState([]);
    const [viewingPupil, setViewingPupil] = useState(null);
    const [isDownloading, setIsDownloading] = useState(false);

    useEffect(() => {
        if (!currentSchoolId) return;
        const q = query(
            collection(db, "PupilsReg"),
            where("schoolId", "==", currentSchoolId)
        );
        const unsubscribe = onSnapshot(q, (snapshot) => {
            const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
            setPupils(data);
            setSelectedPupilIds(data.map(p => p.id));
        });
        return () => unsubscribe();
    }, [currentSchoolId]);

    const classOptions = ["All", ...new Set(pupils.map(p => p.class).filter(Boolean))];
    const academicYearOptions = ["All", ...new Set(pupils.map(p => p.academicYear).filter(Boolean))];

    const filteredPupils = pupils.filter(p => {
        const matchesClass = selectedClass === "All" || p.class === selectedClass;
        const matchesYear = selectedAcademicYear === "All" || p.academicYear === selectedAcademicYear;
        return matchesClass && matchesYear;
    });

    const totalPages = Math.ceil(filteredPupils.length / CARDS_PER_BROWSER_PAGE) || 1;
    const startIndex = (currentPage - 1) * CARDS_PER_BROWSER_PAGE;
    const visiblePupils = filteredPupils.slice(startIndex, startIndex + CARDS_PER_BROWSER_PAGE);

    const handleNext = () => currentPage < totalPages && setCurrentPage(currentPage + 1);
    const handlePrevious = () => currentPage > 1 && setCurrentPage(currentPage - 1);

    const toggleSelectPupil = (id) => {
        setSelectedPupilIds((prev) =>
            prev.includes(id) ? prev.filter((pId) => pId !== id) : [...prev, id]
        );
    };

    const isAllVisibleSelected = visiblePupils.length > 0 && visiblePupils.every(p => selectedPupilIds.includes(p.id));

    const toggleSelectAllVisible = () => {
        const visibleIds = visiblePupils.map(p => p.id);
        if (isAllVisibleSelected) {
            setSelectedPupilIds(prev => prev.filter(id => !visibleIds.includes(id)));
        } else {
            setSelectedPupilIds(prev => [...new Set([...prev, ...visibleIds])]);
        }
    };

    // ---- DIRECT SINGLE HIGH-RES JPG DOWNLOAD (600 DPI FOR EPSON L8050) ----
    const handleDownloadSingle = async (pupil) => {
        if (!pupil || isDownloading) return;

        try {
            setIsDownloading(true);

            const isSelected = selectedPupilIds.includes(pupil.id);
            const topBottomBg = "#ffffff";
            const bodyBg = isSelected ? "#fdfbf7" : "#E8D5BD";
            const headingColor = "#4a2c11";
            const subtextColor = "#653818";
            const bodyTextColor = "#2d1a0a";
            const dividerColor = "#d6c3ad";

            // 3.55in x 2.25in at 600 DPI => 2130 x 1350 px
            const DPI = 600;
            const scale = DPI / 96; // Relative to 96px/in CSS screen units
            const width = Math.round(3.55 * DPI);
            const height = Math.round(2.25 * DPI);

            const canvas = document.createElement("canvas");
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext("2d");

            // Solid base (JPEG does not support transparency)
            ctx.fillStyle = bodyBg;
            ctx.fillRect(0, 0, width, height);

            // Clip to rounded card boundary
            ctx.save();
            drawRoundedRect(ctx, 0, 0, width, height, 8 * scale);
            ctx.clip();

            // Card body background (light brown)
            ctx.fillStyle = bodyBg;
            ctx.fillRect(0, 0, width, height);

            // Header bar (white)
            const headerH = 38 * scale;
            ctx.fillStyle = topBottomBg;
            ctx.fillRect(0, 0, width, headerH);

            ctx.strokeStyle = dividerColor;
            ctx.lineWidth = 1 * scale;
            ctx.beginPath();
            ctx.moveTo(0, headerH);
            ctx.lineTo(width, headerH);
            ctx.stroke();

            // Footer bar (white)
            const footerH = 38 * scale;
            const footerY = height - footerH;
            ctx.fillStyle = topBottomBg;
            ctx.fillRect(0, footerY, width, footerH);

            ctx.strokeStyle = dividerColor;
            ctx.lineWidth = 1 * scale;
            ctx.beginPath();
            ctx.moveTo(0, footerY);
            ctx.lineTo(width, footerY);
            ctx.stroke();

            // Load logo, pupil photo, and QR code SVG
            const qrSvgEl = modalPreviewRef.current?.querySelector("svg");
            const [logoImg, photoImg, qrImg] = await Promise.all([
                loadImage(schoolLogoUrl),
                loadImage(pupil.userPhotoUrl),
                loadSvgAsImage(qrSvgEl, Math.round(42 * scale))
            ]);

            // Header Logo
            let textStartX = 8 * scale;
            if (logoImg) {
                const logoBoxX = 8 * scale;
                const logoBoxY = 6 * scale;
                const logoBoxSize = 26 * scale;

                ctx.fillStyle = "#ffffff";
                drawRoundedRect(ctx, logoBoxX, logoBoxY, logoBoxSize, logoBoxSize, 3 * scale);
                ctx.fill();

                ctx.drawImage(
                    logoImg,
                    logoBoxX + 1.5 * scale,
                    logoBoxY + 1.5 * scale,
                    logoBoxSize - 3 * scale,
                    logoBoxSize - 3 * scale
                );

                textStartX = logoBoxX + logoBoxSize + 6 * scale;
            }

            // School Name & Motto
            ctx.textAlign = "left";
            ctx.textBaseline = "middle";
            ctx.fillStyle = headingColor;
            ctx.font = `bold ${Math.round(10.5 * scale)}px Arial, sans-serif`;
            const titleText = ("SHEIKH TAIS ACADEMY Senior Secondary").toUpperCase();
            ctx.fillText(
                titleText,
                textStartX,
                schoolMotto ? 13 * scale : headerH / 2,
                width - textStartX - 8 * scale
            );

            if (schoolMotto) {
                ctx.fillStyle = subtextColor;
                ctx.font = `normal ${Math.round(9.5 * scale)}px Arial, sans-serif`;
                ctx.fillText(
                    schoolMotto,
                    textStartX,
                    27 * scale,
                    width - textStartX - 8 * scale
                );
            }

            // Pupil Photo (100px x 100px scaled)
            const photoX = 8 * scale;
            const photoSize = 100 * scale;
            const photoY = headerH + (footerY - headerH - photoSize) / 2;

            ctx.save();
            drawRoundedRect(ctx, photoX, photoY, photoSize, photoSize, 5 * scale);
            ctx.clip();

            if (photoImg) {
                drawCoverImage(ctx, photoImg, photoX, photoY, photoSize, photoSize);
            } else {
                ctx.fillStyle = "#e5e7eb";
                ctx.fillRect(photoX, photoY, photoSize, photoSize);
            }
            ctx.restore();

            ctx.strokeStyle = headingColor;
            ctx.lineWidth = 1.5 * scale;
            drawRoundedRect(ctx, photoX, photoY, photoSize, photoSize, 5 * scale);
            ctx.stroke();

            // Pupil Details
            const infoX = photoX + photoSize + 10 * scale;
            const infoMaxW = width - infoX - 8 * scale;

            ctx.textBaseline = "top";
            ctx.fillStyle = "#800000";
            ctx.font = `bold ${Math.round(14.5 * scale)}px Arial, sans-serif`;

            const nameLines = wrapTextLines(ctx, pupil.studentName || "", infoMaxW);
            const totalTextHeight = 65 * scale;
            let currentY = photoY + (photoSize - totalTextHeight) / 2;
            const nameLineHeight = 17.5 * scale;

            nameLines.slice(0, 2).forEach((line) => {
                ctx.fillText(line, infoX, currentY, infoMaxW);
                currentY += nameLineHeight;
            });

            currentY += 4 * scale;

            // ID Row
            ctx.font = `bold ${Math.round(13.5 * scale)}px Arial, sans-serif`;
            ctx.fillStyle = headingColor;
            ctx.fillText("ID: ", infoX, currentY);
            const idLabelW = ctx.measureText("ID: ").width;
            ctx.fillStyle = bodyTextColor;
            ctx.font = `normal ${Math.round(13.5 * scale)}px Arial, sans-serif`;
            ctx.fillText(pupil.registrationFormNo || "", infoX + idLabelW, currentY, infoMaxW - idLabelW);

            currentY += 18 * scale;

            // Level Row
            ctx.font = `bold ${Math.round(13.5 * scale)}px Arial, sans-serif`;
            ctx.fillStyle = headingColor;
            ctx.fillText("Level: ", infoX, currentY);
            const lvlLabelW = ctx.measureText("Level: ").width;
            ctx.fillStyle = bodyTextColor;
            ctx.font = `normal ${Math.round(13.5 * scale)}px Arial, sans-serif`;
            ctx.fillText(formatClassName(pupil.class), infoX + lvlLabelW, currentY, infoMaxW - lvlLabelW);

            // Floating QR Code
            if (qrImg) {
                const qrSize = 42 * scale;
                const qrPad = 2.5 * scale;
                const qrBoxSize = qrSize + qrPad * 2;
                const qrX = width - 35 * scale - qrBoxSize;
                const qrY = height - 30 * scale - qrBoxSize;

                ctx.fillStyle = "#ffffff";
                drawRoundedRect(ctx, qrX, qrY, qrBoxSize, qrBoxSize, 4 * scale);
                ctx.fill();

                ctx.strokeStyle = headingColor;
                ctx.lineWidth = 1 * scale;
                ctx.stroke();

                ctx.drawImage(qrImg, qrX + qrPad, qrY + qrPad, qrSize, qrSize);
            }

            // Footer Text
            ctx.textBaseline = "middle";
            ctx.fillStyle = bodyTextColor;
            const footerMaxW = width - 68 * scale;

            if (schoolAddress || schoolContact) {
                if (schoolAddress) {
                    ctx.font = `italic 500 ${Math.round(9.5 * scale)}px Arial, sans-serif`;
                    ctx.fillText(`"${schoolAddress}"`, 8 * scale, footerY + 12 * scale, footerMaxW);
                }
                if (schoolContact) {
                    ctx.font = `500 ${Math.round(9.5 * scale)}px Arial, sans-serif`;
                    ctx.fillText(`Tel: ${schoolContact}`, 8 * scale, footerY + 25 * scale, footerMaxW);
                }
            } else {
                ctx.font = `500 ${Math.round(10 * scale)}px Arial, sans-serif`;
                ctx.fillText("Official School Pass", 8 * scale, footerY + footerH / 2);
            }

            ctx.restore();

            // Outer border
            ctx.strokeStyle = headingColor;
            ctx.lineWidth = 2 * scale;
            drawRoundedRect(ctx, scale, scale, width - 2 * scale, height - 2 * scale, 8 * scale);
            ctx.stroke();

            // Trigger JPG download
            const jpgDataUrl = canvas.toDataURL("image/jpeg", 1.0);
            const link = document.createElement("a");
            const safeName = (
                pupil.studentName ||
                pupil.registrationFormNo ||
                "pupil_id_card"
            )
                .trim()
                .replace(/[^a-z0-9_-]+/gi, "_");

            link.download = `${safeName}_SSS_ID_Card.jpg`;
            link.href = jpgDataUrl;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
        } catch (err) {
            console.error("Failed to download ID card JPG:", err);
        } finally {
            setIsDownloading(false);
        }
    };

    return (
        <div style={{ padding: "20px", display: "flex", flexDirection: "column", alignItems: "center", minHeight: "100vh", background: "#fdfbf7" }}>
            {/* STRICT PRINT CSS TO HIDE UNSELECTED CARDS AND INTERFACE */}
            <style>
                {`
                    @media print {
                        body * {
                            visibility: hidden !important;
                        }
                        .printable-card, .printable-card * {
                            visibility: visible !important;
                        }
                        .grid {
                            position: absolute !important;
                            left: 0 !important;
                            top: 0 !important;
                            display: grid !important;
                            grid-template-columns: repeat(${CARDS_PER_ROW}, ${CARD_WIDTH}) !important;
                            gap: ${GAP_BETWEEN_CARDS} !important;
                            justify-content: center !important;
                            margin: 0 !important;
                            padding: 0 !important;
                        }
                        .unselected-card {
                            display: none !important;
                        }
                        .print\\:hidden { 
                            display: none !important; 
                        }
                        @page { 
                            size: A4 portrait; 
                            margin: 0.4in; 
                        }
                        body {
                            -webkit-print-color-adjust: exact !important;
                            print-color-adjust: exact !important;
                            margin: 0 !important;
                            background: white !important;
                            overflow: visible !important;
                        }
                    }
                `}
            </style>

            {/* Action Bar */}
            <div className="print:hidden" style={{ width: "100%", maxWidth: "800px", marginBottom: "20px", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "15px" }}>
                <h2 style={{ fontSize: "24px", fontWeight: "bold", margin: 0, color: "#4a2c11" }}>Pupil & Staff ID Cards</h2>
                <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>

                    <button
                        onClick={toggleSelectAllVisible}
                        style={{ padding: "6px 12px", background: "#653818", color: "#fff", border: "none", borderRadius: "4px", cursor: "pointer", display: "flex", alignItems: "center", gap: "6px", fontSize: "14px", fontWeight: "600" }}
                    >
                        {isAllVisibleSelected ? <FaCheckSquare /> : <FaSquare />}
                        {isAllVisibleSelected ? "Deselect Page" : "Select Page"}
                    </button>

                    <div style={{ display: "flex", alignItems: "center", gap: "5px" }}>
                        <label style={{ fontSize: "14px", fontWeight: "600", color: "#4a2c11" }}>Class:</label>
                        <select
                            value={selectedClass}
                            onChange={(e) => {
                                setSelectedClass(e.target.value);
                                setCurrentPage(1);
                            }}
                            style={{ padding: "6px 12px", borderRadius: "4px", border: "1px solid #c8b6a6", background: "#fff" }}
                        >
                            {classOptions.map((cls) => (
                                <option key={cls} value={cls}>{cls}</option>
                            ))}
                        </select>
                    </div>

                    <div style={{ display: "flex", alignItems: "center", gap: "5px" }}>
                        <label style={{ fontSize: "14px", fontWeight: "600", color: "#4a2c11" }}>Year:</label>
                        <select
                            value={selectedAcademicYear}
                            onChange={(e) => {
                                setSelectedAcademicYear(e.target.value);
                                setCurrentPage(1);
                            }}
                            style={{ padding: "6px 12px", borderRadius: "4px", border: "1px solid #c8b6a6", background: "#fff" }}
                        >
                            {academicYearOptions.map((year) => (
                                <option key={year} value={year}>{year}</option>
                            ))}
                        </select>
                    </div>

                    <button
                        onClick={() => window.print()}
                        disabled={selectedPupilIds.length === 0}
                        style={{
                            padding: "8px 16px",
                            background: selectedPupilIds.length === 0 ? "#9ca3af" : "#4a2c11",
                            color: "#fff",
                            border: "none",
                            borderRadius: "6px",
                            cursor: selectedPupilIds.length === 0 ? "not-allowed" : "pointer",
                            display: "flex",
                            alignItems: "center",
                            gap: "6px",
                            fontWeight: "600"
                        }}
                    >
                        <FaPrint /> Print Selected ({selectedPupilIds.length})
                    </button>
                </div>
            </div>

            {/* Pagination controls */}
            {totalPages > 1 && (
                <div className="print:hidden" style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: "15px", marginBottom: "20px" }}>
                    <button
                        onClick={handlePrevious}
                        disabled={currentPage === 1}
                        style={{ padding: "6px 12px", background: "#e6ded6", color: "#4a2c11", border: "none", borderRadius: "6px", cursor: currentPage === 1 ? "not-allowed" : "pointer", opacity: currentPage === 1 ? 0.5 : 1, display: "flex", alignItems: "center", gap: "5px", fontWeight: "600" }}
                    >
                        <FaArrowLeft size={12} /> Previous
                    </button>
                    <span style={{ fontSize: "14px", fontWeight: "600", color: "#4a2c11" }}>
                        Page {currentPage} of {totalPages}
                    </span>
                    <button
                        onClick={handleNext}
                        disabled={currentPage === totalPages}
                        style={{ padding: "6px 12px", background: "#e6ded6", color: "#4a2c11", border: "none", borderRadius: "6px", cursor: currentPage === totalPages ? "not-allowed" : "pointer", opacity: currentPage === totalPages ? 0.5 : 1, display: "flex", alignItems: "center", gap: "5px", fontWeight: "600" }}
                    >
                        Next <FaArrowRight size={12} />
                    </button>
                </div>
            )}

            {/* ID Cards Grid */}
            <div
                className="grid"
                style={{
                    display: "grid",
                    gridTemplateColumns: `repeat(${CARDS_PER_ROW}, ${CARD_WIDTH})`,
                    gap: GAP_BETWEEN_CARDS,
                    justifyContent: "center",
                    width: "100%",
                    maxWidth: "800px"
                }}
            >
                {visiblePupils.length > 0 ? (
                    visiblePupils.map((pupil) => {
                        const isSelected = selectedPupilIds.includes(pupil.id);
                        const bodyBg = isSelected ? "#fdfbf7" : "#E8D5BD";
                        const topBottomBg = "#ffffff";
                        const headingColor = "#4a2c11";
                        const subtextColor = "#653818";
                        const bodyTextColor = "#2d1a0a";

                        return (
                            <div
                                key={pupil.id}
                                className={isSelected ? "printable-card" : "unselected-card"}
                                style={{
                                    width: CARD_WIDTH,
                                    height: CARD_HEIGHT,
                                    border: isSelected ? "2px solid #4a2c11" : "1px dashed #c8b6a6",
                                    borderRadius: "8px",
                                    overflow: "hidden",
                                    boxSizing: "border-box",
                                    display: "flex",
                                    flexDirection: "column",
                                    justifyContent: "space-between",
                                    background: bodyBg,
                                    boxShadow: isSelected ? "0 2px 6px rgba(0,0,0,0.12)" : "none",
                                    pageBreakInside: "avoid",
                                    position: "relative",
                                    opacity: isSelected ? 1 : 0.6
                                }}
                            >
                                {/* Checkbox Selector (Hidden on print) */}
                                <div
                                    className="print:hidden"
                                    onClick={() => toggleSelectPupil(pupil.id)}
                                    style={{
                                        position: "absolute",
                                        top: "4px",
                                        right: "4px",
                                        zIndex: 10,
                                        background: "rgba(255, 255, 255, 0.9)",
                                        borderRadius: "4px",
                                        padding: "2px 4px",
                                        cursor: "pointer",
                                        display: "flex",
                                        alignItems: "center",
                                        boxShadow: "0 1px 3px rgba(0,0,0,0.2)"
                                    }}
                                >
                                    <input
                                        type="checkbox"
                                        checked={isSelected}
                                        onChange={() => {}} // Handled by parent div click
                                        style={{ cursor: "pointer" }}
                                    />
                                </div>

                                {/* Header (White) */}
                                <div style={{
                                    background: topBottomBg,
                                    padding: "4px 8px",
                                    display: "flex",
                                    alignItems: "center",
                                    gap: "6px",
                                    minHeight: "36px",
                                    borderBottom: "1px solid #d6c3ad"
                                }}>
                                    {schoolLogoUrl && (
                                        <img
                                            src={schoolLogoUrl}
                                            alt="School Logo"
                                            style={{ width: "26px", height: "26px", objectFit: "contain", borderRadius: "3px", background: "#fff", padding: "1px", flexShrink: 0 }}
                                        />
                                    )}
                                    <div style={{ flex: 1, overflow: "hidden", lineHeight: "1.1" }}>
                                        <div style={{
                                            fontWeight: "bold",
                                            fontSize: "10.5px",
                                            color: headingColor,
                                            textTransform: "uppercase",
                                            wordBreak: "break-word",
                                            display: "-webkit-box",
                                            WebkitLineClamp: 2,
                                            WebkitBoxOrient: "vertical",
                                            overflow: "hidden"
                                        }}>
                                            {"SHEIKH TAIS ACADEMY Senior Secondary"}
                                        </div>
                                        {schoolMotto && (
                                            <div style={{ fontSize: "10.5px", color: subtextColor, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                                                {schoolMotto}
                                            </div>
                                        )}
                                    </div>
                                </div>

                                {/* Card Body (Light Brown) */}
                                <div style={{
                                    flex: 1,
                                    background: bodyBg,
                                    display: "flex",
                                    gap: "8px",
                                    alignItems: "center",
                                    padding: "0 8px",
                                    color: bodyTextColor
                                }}>
                                    <img
                                        src={pupil.userPhotoUrl || "https://via.placeholder.com/80"}
                                        alt={pupil.studentName}
                                        style={{ width: "100px", height: "100px", borderRadius: "5px", objectFit: "cover", border: "1.5px solid #4a2c11", flexShrink: 0 }}
                                    />
                                    <div style={{ fontSize: "10px", lineHeight: "1.3", flex: 1, overflow: "hidden", color: bodyTextColor }}>
                                        <div
                                            style={{
                                                fontWeight: "bold",
                                                fontSize: "15px",
                                                color: "#800000",
                                                whiteSpace: "normal",
                                                overflow: "visible",
                                                textOverflow: "unset",
                                                overflowWrap: "break-word"
                                            }}
                                        >
                                            {pupil.studentName}
                                        </div>
                                        <div style={{ fontSize: "15px", color: bodyTextColor }}><strong style={{ color: headingColor }}>ID:</strong> {pupil.registrationFormNo}</div>
                                        <div style={{ fontSize: "15px", color: bodyTextColor }}><strong style={{ color: headingColor }}>Level:</strong> {formatClassName(pupil.class)}</div>
                                    </div>
                                </div>

                                {/* Floating QR Code */}
                                <div style={{
                                    position: "absolute",
                                    bottom: "30px",
                                    right: "35px",
                                    background: "#fff",
                                    padding: "2px",
                                    borderRadius: "4px",
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "center",
                                    boxShadow: "0 1px 4px rgba(0,0,0,0.25)",
                                    border: "1px solid #4a2c11",
                                    zIndex: 2
                                }}>
                                    <QRCodeSVG
                                        value={pupil.studentID || ""}
                                        size={42}
                                        level="M"
                                        includeMargin={false}
                                    />
                                </div>

                                {/* Card Footer (White) */}
                                <div style={{
                                    display: "flex",
                                    alignItems: "center",
                                    background: topBottomBg,
                                    padding: "4px 8px",
                                    minHeight: "36px",
                                    paddingRight: "60px",
                                    borderTop: "1px solid #d6c3ad"
                                }}>
                                    <div style={{ fontSize: "10px", color: bodyTextColor, lineHeight: "1.1", overflow: "hidden" }}>
                                        {schoolAddress && <div style={{ fontStyle: "italic", fontWeight: "500", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>"{schoolAddress}"</div>}
                                        {schoolContact && <div style={{ whiteSpace: "nowrap", overflow: "hidden", fontWeight: "500", textOverflow: "ellipsis" }}>Tel: {schoolContact}</div>}
                                        {!schoolAddress && !schoolContact && <div>Official School Pass</div>}
                                    </div>
                                </div>

                                {/* View & Direct JPG Download Buttons */}
                                <div
                                    className="print:hidden"
                                    style={{
                                        position: "absolute",
                                        bottom: "5px",
                                        right: "5px",
                                        zIndex: 5,
                                        display: "flex",
                                        gap: "4px"
                                    }}
                                >
                                    <button
                                        type="button"
                                        onClick={() => setViewingPupil(pupil)}
                                        style={{
                                            background: "#ffffff",
                                            color: "#4a2c11",
                                            border: "1px solid #4a2c11",
                                            borderRadius: "4px",
                                            padding: "2px 5px",
                                            fontSize: "9.5px",
                                            fontWeight: "bold",
                                            cursor: "pointer",
                                            display: "flex",
                                            alignItems: "center",
                                            gap: "3px"
                                        }}
                                    >
                                        <FaEye /> View
                                    </button>
                                    <button
                                        type="button"
                                        disabled={isDownloading}
                                        onClick={() => handleDownloadSingle(pupil)}
                                        style={{
                                            background: "#f3e5ab",
                                            color: "#4a2c11",
                                            border: "1px solid #4a2c11",
                                            borderRadius: "4px",
                                            padding: "2px 5px",
                                            fontSize: "9.5px",
                                            fontWeight: "bold",
                                            cursor: isDownloading ? "not-allowed" : "pointer",
                                            display: "flex",
                                            alignItems: "center",
                                            gap: "3px"
                                        }}
                                    >
                                        <FaDownload /> JPG
                                    </button>
                                </div>
                            </div>
                        );
                    })
                ) : (
                    <div style={{ gridColumn: "1 / -1", textAlign: "center", color: "#6b7280", padding: "40px" }}>
                        No pupils found for the selected filters.
                    </div>
                )}
            </div>

            {/* SINGLE PUPIL PREVIEW MODAL */}
            {viewingPupil && (
                <div
                    className="print:hidden"
                    onClick={() => setViewingPupil(null)}
                    style={{
                        position: "fixed",
                        inset: 0,
                        background: "rgba(0,0,0,0.7)",
                        zIndex: 9999,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        padding: "15px"
                    }}
                >
                    <div
                        onClick={(e) => e.stopPropagation()}
                        style={{
                            background: "#fff",
                            padding: "20px",
                            borderRadius: "10px",
                            width: "100%",
                            maxWidth: "500px",
                            display: "flex",
                            flexDirection: "column",
                            alignItems: "center",
                            gap: "15px"
                        }}
                    >
                        <div
                            style={{
                                width: "100%",
                                display: "flex",
                                justifyContent: "space-between",
                                alignItems: "center"
                            }}
                        >
                            <h3 style={{ margin: 0, color: "#4a2c11", fontSize: "18px" }}>
                                Pupil ID Card Preview
                            </h3>
                            <button
                                onClick={() => setViewingPupil(null)}
                                style={{
                                    background: "none",
                                    border: "none",
                                    fontSize: "20px",
                                    cursor: "pointer",
                                    color: "#6b7280"
                                }}
                            >
                                <FaTimes />
                            </button>
                        </div>

                        <div
                            ref={modalPreviewRef}
                            style={{
                                width: CARD_WIDTH,
                                height: CARD_HEIGHT,
                                border: "2px solid #4a2c11",
                                borderRadius: "8px",
                                overflow: "hidden",
                                boxSizing: "border-box",
                                display: "flex",
                                flexDirection: "column",
                                justifyContent: "space-between",
                                background: "#fdfbf7",
                                position: "relative"
                            }}
                        >
                            <div style={{
                                background: "#ffffff",
                                padding: "4px 8px",
                                display: "flex",
                                alignItems: "center",
                                gap: "6px",
                                minHeight: "36px",
                                borderBottom: "1px solid #d6c3ad"
                            }}>
                                {schoolLogoUrl && (
                                    <img
                                        src={schoolLogoUrl}
                                        alt="School Logo"
                                        style={{ width: "26px", height: "26px", objectFit: "contain", borderRadius: "3px", background: "#fff", padding: "1px", flexShrink: 0 }}
                                    />
                                )}
                                <div style={{ flex: 1, overflow: "hidden", lineHeight: "1.1" }}>
                                    <div style={{
                                        fontWeight: "bold",
                                        fontSize: "10.5px",
                                        color: "#4a2c11",
                                        textTransform: "uppercase",
                                        overflow: "hidden"
                                    }}>
                                        {"SHEIKH TAIS ACADEMY Senior Secondary"}
                                    </div>
                                    {schoolMotto && (
                                        <div style={{ fontSize: "10.5px", color: "#653818", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                                            {schoolMotto}
                                        </div>
                                    )}
                                </div>
                            </div>

                            <div style={{ flex: 1, background: "#fdfbf7", display: "flex", gap: "8px", alignItems: "center", padding: "0 8px", color: "#2d1a0a" }}>
                                <img
                                    src={viewingPupil.userPhotoUrl || "https://via.placeholder.com/80"}
                                    alt={viewingPupil.studentName}
                                    style={{ width: "100px", height: "100px", borderRadius: "5px", objectFit: "cover", border: "1.5px solid #4a2c11", flexShrink: 0 }}
                                />
                                <div style={{ fontSize: "10px", lineHeight: "1.3", flex: 1, overflow: "hidden", color: "#2d1a0a" }}>
                                    <div style={{
                                        fontWeight: "bold",
                                        fontSize: "15px",
                                        color: "#800000",
                                        whiteSpace: "normal",
                                        overflowWrap: "break-word"
                                    }}>
                                        {viewingPupil.studentName}
                                    </div>
                                    <div style={{ fontSize: "15px", color: "#2d1a0a" }}><strong style={{ color: "#4a2c11" }}>ID:</strong> {viewingPupil.registrationFormNo}</div>
                                    <div style={{ fontSize: "15px", color: "#2d1a0a" }}><strong style={{ color: "#4a2c11" }}>Level:</strong> {formatClassName(viewingPupil.class)}</div>
                                </div>
                            </div>

                            <div style={{
                                position: "absolute",
                                bottom: "30px",
                                right: "35px",
                                background: "#fff",
                                padding: "2px",
                                borderRadius: "4px",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                boxShadow: "0 1px 4px rgba(0,0,0,0.25)",
                                border: "1px solid #4a2c11",
                                zIndex: 2
                            }}>
                                <QRCodeSVG
                                    value={viewingPupil.studentID || ""}
                                    size={42}
                                    level="M"
                                    includeMargin={false}
                                />
                            </div>

                            <div style={{
                                display: "flex",
                                alignItems: "center",
                                background: "#ffffff",
                                padding: "4px 8px",
                                minHeight: "36px",
                                paddingRight: "60px",
                                borderTop: "1px solid #d6c3ad"
                            }}>
                                <div style={{ fontSize: "10px", color: "#2d1a0a", lineHeight: "1.1", overflow: "hidden" }}>
                                    {schoolAddress && <div style={{ fontStyle: "italic", fontWeight: "500", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>"{schoolAddress}"</div>}
                                    {schoolContact && <div style={{ whiteSpace: "nowrap", overflow: "hidden", fontWeight: "500", textOverflow: "ellipsis" }}>Tel: {schoolContact}</div>}
                                    {!schoolAddress && !schoolContact && <div>Official School Pass</div>}
                                </div>
                            </div>
                        </div>

                        <div style={{ display: "flex", justifyContent: "center", gap: "10px", flexWrap: "wrap", width: "100%" }}>
                            <button
                                onClick={() => handleDownloadSingle(viewingPupil)}
                                disabled={isDownloading}
                                style={{
                                    padding: "10px 16px",
                                    background: isDownloading ? "#9ca3af" : "#4a2c11",
                                    color: "#fff",
                                    border: "none",
                                    borderRadius: "6px",
                                    cursor: isDownloading ? "not-allowed" : "pointer",
                                    display: "flex",
                                    alignItems: "center",
                                    gap: "8px",
                                    fontWeight: "600"
                                }}
                            >
                                <FaDownload />
                                {isDownloading ? "Downloading..." : "Download JPG"}
                            </button>

                            <button
                                onClick={() => setViewingPupil(null)}
                                style={{
                                    padding: "10px 16px",
                                    background: "#e5e7eb",
                                    color: "#374151",
                                    border: "none",
                                    borderRadius: "6px",
                                    cursor: "pointer",
                                    fontWeight: "600"
                                }}
                            >
                                Close
                            </button>
                        </div>

                        <small style={{ color: "#6b7280", textAlign: "center" }}>
                            Downloads a 600 DPI JPG (3.55in × 2.25in) directly for your Epson L8050.
                        </small>
                    </div>
                </div>
            )}
        </div>
    );
};

export default PupilIDCard;