import React, { useState, useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import { QRCodeSVG } from "qrcode.react";
import { collection, query, where, onSnapshot } from "firebase/firestore";
import { db } from "../../../firebase";
import { useAuth } from "../Security/AuthContext";
import {
    FaPrint,
    FaCheckSquare,
    FaSquare,
    FaSearch,
    FaTimes,
    FaCheck,
    FaEye,
    FaDownload
} from "react-icons/fa";

// ---- CARD DIMENSIONS ----
const CARD_WIDTH = "3.55in";
const CARD_HEIGHT = "2.25in";
const GAP_BETWEEN_CARDS = "0.35in";
const CARDS_PER_ROW = 2;

// ---- CANVAS HELPER FUNCTIONS ----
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
    const [searchQuery, setSearchQuery] = useState("");

    // Track selected IDs (Deselected by default)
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
        });
        return () => unsubscribe();
    }, [currentSchoolId]);

    // Reset selections ONLY when a new class is selected
    const handleClassChange = (e) => {
        setSelectedClass(e.target.value);
        setSelectedPupilIds([]);
    };

    // Extract unique classes and academic years for dropdown filters
    const classOptions = ["All", ...new Set(pupils.map(p => p.class).filter(Boolean))];
    const academicYearOptions = ["All", ...new Set(pupils.map(p => p.academicYear).filter(Boolean))];

    // Filter pupils by Class, Academic Year, and Name Search
    const filteredPupils = pupils.filter(p => {
        const matchesClass = selectedClass === "All" || p.class === selectedClass;
        const matchesYear = selectedAcademicYear === "All" || p.academicYear === selectedAcademicYear;
        const matchesName = !searchQuery.trim() ||
            (p.studentName && p.studentName.toLowerCase().includes(searchQuery.toLowerCase().trim()));

        return matchesClass && matchesYear && matchesName;
    });

    // Selection handlers
    const toggleSelectPupil = (id) => {
        setSelectedPupilIds(prev =>
            prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
        );
    };

    // Select visible cards without clearing prior selections from other searches/years
    const handleSelectAllVisible = () => {
        const visibleIds = filteredPupils.map(p => p.id);
        setSelectedPupilIds(prev => Array.from(new Set([...prev, ...visibleIds])));
    };

    // Deselect only currently visible cards
    const handleDeselectAllVisible = () => {
        const visibleIds = filteredPupils.map(p => p.id);
        setSelectedPupilIds(prev => prev.filter(id => !visibleIds.includes(id)));
    };

    // ---- DIRECT SINGLE HIGH-RES JPG DOWNLOAD (600 DPI FOR EPSON L8050) ----
    const handleDownloadSingle = async (pupil) => {
        if (!pupil || isDownloading) return;

        try {
            setIsDownloading(true);

            // 3.55in x 2.25in at 600 DPI => 2130 x 1350 px
            const DPI = 600;
            const scale = DPI / 96;
            const width = Math.round(3.55 * DPI);
            const height = Math.round(2.25 * DPI);

            const canvas = document.createElement("canvas");
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext("2d");

            ctx.fillStyle = "#ffffff";
            ctx.fillRect(0, 0, width, height);

            ctx.save();
            drawRoundedRect(ctx, 0, 0, width, height, 8 * scale);
            ctx.clip();

            // Card Body Gradient (#ffffff -> #fffde7)
            const bodyGrad = ctx.createLinearGradient(0, 0, width, height);
            bodyGrad.addColorStop(0, "#ffffff");
            bodyGrad.addColorStop(1, "#fffde7");
            ctx.fillStyle = bodyGrad;
            ctx.fillRect(0, 0, width, height);

            // Header bar gradient (#1E88E5 -> #0D47A1)
            const headerH = 38 * scale;
            const headerGrad = ctx.createLinearGradient(0, 0, width, 0);
            headerGrad.addColorStop(0, "#1E88E5");
            headerGrad.addColorStop(1, "#0D47A1");
            ctx.fillStyle = headerGrad;
            ctx.fillRect(0, 0, width, headerH);

            // Footer bar gradient (#0D47A1 -> #1A237E)
            const footerH = 38 * scale;
            const footerY = height - footerH;
            const footerGrad = ctx.createLinearGradient(0, 0, width, 0);
            footerGrad.addColorStop(0, "#0D47A1");
            footerGrad.addColorStop(1, "#1A237E");
            ctx.fillStyle = footerGrad;
            ctx.fillRect(0, footerY, width, footerH);

            // Load logo, pupil photo, and QR code SVG
            const qrSvgEl = modalPreviewRef.current?.querySelector("svg");
            const [logoImg, photoImg, qrImg] = await Promise.all([
                loadImage(schoolLogoUrl),
                loadImage(pupil.userPhotoUrl),
                loadSvgAsImage(qrSvgEl, Math.round(42 * scale))
            ]);

            // Header Logo (35px x 35px scaled)
            let textStartX = 8 * scale;
            if (logoImg) {
                const logoBoxX = 8 * scale;
                const logoBoxY = (headerH - 35 * scale) / 2;
                const logoBoxSize = 35 * scale;

                ctx.fillStyle = "#ffffff";
                drawRoundedRect(ctx, logoBoxX, logoBoxY, logoBoxSize, logoBoxSize, 3 * scale);
                ctx.fill();

                ctx.save();
                drawRoundedRect(ctx, logoBoxX + 1 * scale, logoBoxY + 1 * scale, logoBoxSize - 2 * scale, logoBoxSize - 2 * scale, 2 * scale);
                ctx.clip();
                drawCoverImage(ctx, logoImg, logoBoxX + 1 * scale, logoBoxY + 1 * scale, logoBoxSize - 2 * scale, logoBoxSize - 2 * scale);
                ctx.restore();

                textStartX = logoBoxX + logoBoxSize + 6 * scale;
            }

            // Academic year on right
            const yearLabel = pupil.academicYear || "";
            ctx.font = `600 ${Math.round(8.5 * scale)}px Arial, sans-serif`;
            const yearW = yearLabel ? ctx.measureText(yearLabel).width + 8 * scale : 0;
            const headerTextMaxW = width - textStartX - yearW - 8 * scale;

            // School Name & Address
            ctx.textAlign = "left";
            ctx.textBaseline = "middle";
            ctx.fillStyle = "#ffffff";
            ctx.font = `bold ${Math.round(10.5 * scale)}px Arial, sans-serif`;
            const titleText = (schoolName || "STUDENT ID CARD").toUpperCase();
            ctx.fillText(
                titleText,
                textStartX,
                schoolAddress ? 13 * scale : headerH / 2,
                headerTextMaxW
            );

            if (schoolAddress) {
                ctx.fillStyle = "#e0f7fa";
                ctx.font = `normal ${Math.round(9.5 * scale)}px Arial, sans-serif`;
                ctx.fillText(
                    schoolAddress,
                    textStartX,
                    27 * scale,
                    headerTextMaxW
                );
            }

            if (yearLabel) {
                ctx.textAlign = "right";
                ctx.fillStyle = "#fff9c4";
                ctx.font = `600 ${Math.round(8.5 * scale)}px Arial, sans-serif`;
                ctx.fillText(yearLabel, width - 8 * scale, headerH / 2);
                ctx.textAlign = "left";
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

            ctx.strokeStyle = "#0D47A1";
            ctx.lineWidth = 1 * scale;
            drawRoundedRect(ctx, photoX, photoY, photoSize, photoSize, 5 * scale);
            ctx.stroke();

            // Pupil Details
            const infoX = photoX + photoSize + 8 * scale;
            const infoMaxW = width - infoX - 8 * scale;

            ctx.textBaseline = "top";
            ctx.fillStyle = "#0D47A1";
            ctx.font = `bold ${Math.round(13 * scale)}px Arial, sans-serif`;

            const nameLines = wrapTextLines(ctx, pupil.studentName || "", infoMaxW);

// Add space above the pupil's name
const nameTopSpacing = 12 * scale;

let currentY = photoY + nameTopSpacing;
const nameLineHeight = 15 * scale;

            nameLines.slice(0, 2).forEach((line) => {
                ctx.fillText(line, infoX, currentY, infoMaxW);
                currentY += nameLineHeight;
            });

            currentY += 2 * scale;
            const rowFontSize = Math.round(12.5 * scale);
            const rowStep = 16 * scale;

            const drawFieldRow = (label, value) => {
                if (!value) return;
                ctx.font = `bold ${rowFontSize}px Arial, sans-serif`;
                ctx.fillStyle = "#1A237E";
                ctx.fillText(`${label}: `, infoX, currentY);
                const labelW = ctx.measureText(`${label}: `).width;
                ctx.font = `normal ${rowFontSize}px Arial, sans-serif`;
                ctx.fillText(String(value), infoX + labelW, currentY, infoMaxW - labelW);
                currentY += rowStep;
            };

            drawFieldRow("ID", pupil.studentID);
            drawFieldRow("Level", pupil.class ? pupil.class.slice(0, 3) : "");
            drawFieldRow("DOB", pupil.dob);
            drawFieldRow("Address", pupil.addressLine1);

            // Floating QR Code (bottom: 15px, right: 35px)
            if (qrImg) {
                const qrSize = 42 * scale;
                const qrPad = 2 * scale;
                const qrBoxSize = qrSize + qrPad * 2;
                const qrX = width - 35 * scale - qrBoxSize;
                const qrY = height - 15 * scale - qrBoxSize;

                ctx.fillStyle = "#ffffff";
                drawRoundedRect(ctx, qrX, qrY, qrBoxSize, qrBoxSize, 4 * scale);
                ctx.fill();

                ctx.drawImage(qrImg, qrX + qrPad, qrY + qrPad, qrSize, qrSize);
            }

            // Footer Text
            ctx.textBaseline = "middle";
            ctx.fillStyle = "#fff9c4";
            const footerMaxW = width - 68 * scale;

            if (schoolMotto || schoolContact) {
                if (schoolMotto) {
                    ctx.font = `italic 500 ${Math.round(9.5 * scale)}px Arial, sans-serif`;
                    ctx.fillText(`"${schoolMotto}"`, 8 * scale, footerY + 12 * scale, footerMaxW);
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

            // Outer border (#0D47A1)
            ctx.strokeStyle = "#0D47A1";
            ctx.lineWidth = 3 * scale;
            drawRoundedRect(ctx, 1.5 * scale, 1.5 * scale, width - 3 * scale, height - 3 * scale, 8 * scale);
            ctx.stroke();

            // Trigger JPG download
            const jpgDataUrl = canvas.toDataURL("image/jpeg", 1.0);
            const link = document.createElement("a");
            const safeName = (
                pupil.studentName ||
                pupil.studentID ||
                "pupil_id_card"
            )
                .trim()
                .replace(/[^a-z0-9_-]+/gi, "_");

            link.download = `${safeName}_ID_Card.jpg`;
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

    const renderCardContent = (pupil) => (
        <>
            {/* Header */}
            <div style={{
                background: "linear-gradient(90deg, #1E88E5 0%, #0D47A1 100%)",
                padding: "4px 8px",
                display: "flex",
                alignItems: "center",
                gap: "6px",
                minHeight: "36px"
            }}>
                {schoolLogoUrl && (
                    <img
                        src={schoolLogoUrl}
                        alt="School Logo"
                        style={{ width: "35px", height: "35px", objectFit: "cover", borderRadius: "3px", background: "#fff", padding: "1px", flexShrink: 0 }}
                    />
                )}
                <div style={{ flex: 1, lineHeight: "1.1", paddingRight: "60px", overflow: "hidden" }}>
                    <div style={{
                        fontWeight: "bold",
                        fontSize: "10.5px",
                        color: "#ffffff",
                        textTransform: "uppercase",
                        wordBreak: "break-word",
                        display: "-webkit-box",
                        WebkitLineClamp: 2,
                        WebkitBoxOrient: "vertical",
                        overflow: "hidden",
                        padding: "4px 0"
                    }}>
                        {schoolName || "STUDENT ID CARD"}
                    </div>
                    {schoolAddress && (
                        <div style={{ fontSize: "9.5px", color: "#e0f7fa", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                            {schoolAddress}
                        </div>
                    )}
                </div>
                <span style={{ fontSize: "8.5px", fontWeight: "600", color: "#fff9c4", whiteSpace: "nowrap", flexShrink: 0, marginLeft: "-18px" }}>
                    {pupil.academicYear || ""}
                </span>
            </div>

            {/* Card Body */}
            <div style={{ display: "flex", gap: "8px", alignItems: "center", padding: "0 8px", margin: "2px 0" }}>
                <img
                    src={pupil.userPhotoUrl || "https://via.placeholder.com/80"}
                    alt={pupil.studentName}
                    style={{ width: "100px", height: "100px", borderRadius: "5px", objectFit: "cover", border: "1px solid #0D47A1", flexShrink: 0 }}
                />
                <div style={{ fontSize: "10px", lineHeight: "1.2", flex: 1, overflow: "hidden", color: "#1A237E" }}>
                    <div style={{
                        fontWeight: "bold",
                        fontSize: "13px",
                        color: "#0D47A1",
                        display: "-webkit-box",
                        WebkitLineClamp: 2,
                        WebkitBoxOrient: "vertical",
                        overflow: "hidden",
                        wordBreak: "break-word",
                        lineHeight: "1.15",
                        marginBottom: "2px"
                    }}>
                        {pupil.studentName}
                    </div>
                    <div style={{ fontSize: "14px" }}><strong>ID:</strong> {pupil.studentID}</div>
                    <div style={{ fontSize: "14px" }}><strong>Level:</strong> {pupil.class ? pupil.class.slice(0, 13) : ""}</div>
                    <div style={{ fontSize: "14px" }}><strong>DOB:</strong> {pupil.dob}</div>
                    <div style={{ fontSize: "14px" }}><strong>Address:</strong> {pupil.addressLine1}</div>
                </div>
            </div>

            {/* Floating QR Code */}
            <div style={{
                position: "absolute",
                bottom: "15px",
                right: "35px",
                background: "#fff",
                padding: "2px",
                borderRadius: "4px",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                boxShadow: "0 1px 4px rgba(0,0,0,0.25)",
                zIndex: 2
            }}>
                <QRCodeSVG
                    value={pupil.studentID || ""}
                    size={42}
                    level="M"
                    includeMargin={false}
                />
            </div>

            {/* Card Footer */}
            <div style={{
                display: "flex",
                alignItems: "center",
                background: "linear-gradient(90deg, #0D47A1 0%, #1A237E 100%)",
                padding: "4px 8px",
                minHeight: "36px",
                paddingRight: "60px"
            }}>
                <div style={{ fontSize: "10px", color: "#fff9c4", lineHeight: "1.1", overflow: "hidden" }}>
                    {schoolMotto && <div style={{ fontStyle: "italic", fontWeight: "500", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>"{schoolMotto}"</div>}
                    {schoolContact && <div style={{ whiteSpace: "nowrap", overflow: "hidden", fontWeight: "500", textOverflow: "ellipsis" }}>Tel: {schoolContact}</div>}
                    {!schoolMotto && !schoolContact && <div>Official School Pass</div>}
                </div>
            </div>
        </>
    );

    return (
        <div style={{ padding: "20px", display: "flex", flexDirection: "column", alignItems: "center", minHeight: "100vh", background: "#f3f4f6" }}>
            {/* STRICT PRINT CSS TO HIDE UNSELECTED CARDS & LAYOUT */}
            <style>
                {`
                    @media print {
                        body * {
                            visibility: hidden !important;
                        }
                        .grid, .grid * {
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
                        .print\\:hidden { 
                            display: none !important; 
                            visibility: hidden !important;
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
            <div className="print:hidden" style={{ width: "100%", maxWidth: "850px", marginBottom: "20px", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "15px" }}>
                <h2 style={{ fontSize: "24px", fontWeight: "bold", margin: 0, color: "#1f2937" }}>Pupil & Staff ID Cards</h2>

                <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
                    {/* Student Name Search Input */}
                    <div style={{ position: "relative", display: "flex", alignItems: "center" }}>
                        <FaSearch style={{ position: "absolute", left: "10px", color: "#9ca3af", fontSize: "12px" }} />
                        <input
                            type="text"
                            placeholder="Search name..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            style={{
                                padding: "6px 28px 6px 30px",
                                borderRadius: "4px",
                                border: "1px solid #ccc",
                                background: "#fff",
                                fontSize: "14px",
                                outline: "none",
                                width: "160px"
                            }}
                        />
                        {searchQuery && (
                            <FaTimes
                                onClick={() => setSearchQuery("")}
                                style={{ position: "absolute", right: "10px", color: "#9ca3af", cursor: "pointer", fontSize: "12px" }}
                            />
                        )}
                    </div>

                    {/* Class Filter Dropdown */}
                    <div style={{ display: "flex", alignItems: "center", gap: "5px" }}>
                        <label style={{ fontSize: "14px", fontWeight: "600", color: "#374151" }}>Class:</label>
                        <select
                            value={selectedClass}
                            onChange={handleClassChange}
                            style={{ padding: "6px 12px", borderRadius: "4px", border: "1px solid #ccc", background: "#fff" }}
                        >
                            {classOptions.map((cls) => (
                                <option key={cls} value={cls}>{cls}</option>
                            ))}
                        </select>
                    </div>

                    {/* Academic Year Filter Dropdown */}
                    <div style={{ display: "flex", alignItems: "center", gap: "5px" }}>
                        <label style={{ fontSize: "14px", fontWeight: "600", color: "#374151" }}>Year:</label>
                        <select
                            value={selectedAcademicYear}
                            onChange={(e) => setSelectedAcademicYear(e.target.value)}
                            style={{ padding: "6px 12px", borderRadius: "4px", border: "1px solid #ccc", background: "#fff" }}
                        >
                            {academicYearOptions.map((year) => (
                                <option key={year} value={year}>{year}</option>
                            ))}
                        </select>
                    </div>

                    {/* Print Button */}
                    <button
                        onClick={() => window.print()}
                        disabled={selectedPupilIds.length === 0}
                        style={{
                            padding: "8px 16px",
                            background: selectedPupilIds.length > 0 ? "#0D47A1" : "#9ca3af",
                            color: "#fff",
                            border: "none",
                            borderRadius: "6px",
                            cursor: selectedPupilIds.length > 0 ? "pointer" : "not-allowed",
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

            {/* Quick Selection Toolbar */}
            <div className="print:hidden" style={{ width: "100%", maxWidth: "850px", display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "15px", background: "#fff", padding: "10px 15px", borderRadius: "6px", border: "1px solid #e5e7eb" }}>
                <span style={{ fontSize: "14px", fontWeight: "600", color: "#4b5563" }}>
                    Showing {filteredPupils.length} pupils | <strong style={{ color: "#0D47A1" }}>{selectedPupilIds.length} Total Selected</strong>
                </span>
                <div style={{ display: "flex", gap: "12px" }}>
                    <button
                        onClick={handleSelectAllVisible}
                        style={{ background: "none", border: "none", color: "#0D47A1", fontWeight: "600", cursor: "pointer", display: "flex", alignItems: "center", gap: "4px", fontSize: "13px" }}
                    >
                        <FaCheckSquare /> Select Visible
                    </button>
                    <button
                        onClick={handleDeselectAllVisible}
                        style={{ background: "none", border: "none", color: "#6b7280", fontWeight: "600", cursor: "pointer", display: "flex", alignItems: "center", gap: "4px", fontSize: "13px" }}
                    >
                        <FaSquare /> Deselect Visible
                    </button>
                </div>
            </div>

            {/* ID Cards Grid */}
            <div
                className="grid"
                style={{
                    display: "grid",
                    gridTemplateColumns: `repeat(${CARDS_PER_ROW}, ${CARD_WIDTH})`,
                    gap: GAP_BETWEEN_CARDS,
                    justifyContent: "center",
                    width: "100%",
                    maxWidth: "850px"
                }}
            >
                {filteredPupils.length > 0 ? (
                    filteredPupils.map((pupil) => {
                        const isSelected = selectedPupilIds.includes(pupil.id);

                        return (
                            <div
                                key={pupil.id}
                                className={!isSelected ? "print:hidden" : ""}
                                onClick={() => toggleSelectPupil(pupil.id)}
                                style={{
                                    width: CARD_WIDTH,
                                    height: CARD_HEIGHT,
                                    border: isSelected ? "3px solid #0D47A1" : "1px dashed #9ca3af",
                                    borderRadius: "8px",
                                    overflow: "hidden",
                                    boxSizing: "border-box",
                                    display: "flex",
                                    flexDirection: "column",
                                    justifyContent: "space-between",
                                    background: isSelected
                                        ? "linear-gradient(135deg, #ffffff 0%, #fffde7 100%)"
                                        : "#ffffff",
                                    boxShadow: isSelected ? "0 4px 12px rgba(13, 71, 161, 0.25)" : "none",
                                    opacity: isSelected ? 1 : 0.55,
                                    pageBreakInside: "avoid",
                                    position: "relative",
                                    cursor: "pointer",
                                    transition: "all 0.15s ease"
                                }}
                            >
                                {/* Selection Badge / Tag */}
                                <div
                                    className="print:hidden"
                                    style={{
                                        position: "absolute",
                                        top: "4px",
                                        right: "4px",
                                        zIndex: 10,
                                        background: isSelected ? "#16a34a" : "#e5e7eb",
                                        color: isSelected ? "#ffffff" : "#4b5563",
                                        borderRadius: "4px",
                                        padding: "3px 6px",
                                        display: "flex",
                                        alignItems: "center",
                                        gap: "4px",
                                        fontSize: "10px",
                                        fontWeight: "bold",
                                        boxShadow: "0 1px 3px rgba(0,0,0,0.3)"
                                    }}
                                >
                                    {isSelected ? <><FaCheck size={10} /> Selected</> : "Click to Select"}
                                </div>

                                {renderCardContent(pupil)}

                                {/* View & Direct JPG Download Buttons */}
                                <div
                                    className="print:hidden"
                                    onClick={(e) => e.stopPropagation()}
                                    style={{
                                        position: "absolute",
                                        bottom: "5px",
                                        right: "5px",
                                        zIndex: 10,
                                        display: "flex",
                                        gap: "4px"
                                    }}
                                >
                                    <button
                                        type="button"
                                        onClick={() => setViewingPupil(pupil)}
                                        style={{
                                            background: "#ffffff",
                                            color: "#0D47A1",
                                            border: "1px solid #0D47A1",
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
                                            background: "#fff9c4",
                                            color: "#0D47A1",
                                            border: "1px solid #0D47A1",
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
                        No pupils found matching your search and filter criteria.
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
                            <h3 style={{ margin: 0, color: "#0D47A1", fontSize: "18px" }}>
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
                                border: "3px solid #0D47A1",
                                borderRadius: "8px",
                                overflow: "hidden",
                                boxSizing: "border-box",
                                display: "flex",
                                flexDirection: "column",
                                justifyContent: "space-between",
                                background: "linear-gradient(135deg, #ffffff 0%, #fffde7 100%)",
                                position: "relative"
                            }}
                        >
                            {renderCardContent(viewingPupil)}
                        </div>

                        <div style={{ display: "flex", justifyContent: "center", gap: "10px", flexWrap: "wrap", width: "100%" }}>
                            <button
                                onClick={() => handleDownloadSingle(viewingPupil)}
                                disabled={isDownloading}
                                style={{
                                    padding: "10px 16px",
                                    background: isDownloading ? "#9ca3af" : "#0D47A1",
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