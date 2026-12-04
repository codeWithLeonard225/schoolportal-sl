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

// ---- HELPER FUNCTIONS ----
const formatClassName = (className) => {
    if (!className) return "";
    return className.trim().slice(0, 5);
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

// Draw rounded rectangle helper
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

// Draw cover-fit image (like CSS object-fit: cover)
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

// Wrap text lines on canvas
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

// ---- REUSABLE ID CARD COMPONENT ----
const IDCard = ({
    pupil,
    isSelected,
    isModalPreview = false,
    schoolName,
    schoolLogoUrl,
    schoolMotto,
    schoolAddress,
    schoolContact,
    onSelect,
    onView
}) => {
    return (
        <div
            className="id-card"
            onClick={isModalPreview ? undefined : onSelect}
            style={{
                width: CARD_WIDTH,
                height: CARD_HEIGHT,
                border: isModalPreview
                    ? "2px solid #800000"
                    : isSelected
                    ? "3px solid #800000"
                    : "1px dashed #9ca3af",
                borderRadius: "8px",
                overflow: "hidden",
                boxSizing: "border-box",
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                background:
                    isModalPreview || isSelected
                        ? "linear-gradient(135deg, #fffde7 0%, #fff9c4 100%)"
                        : "#ffffff",
                boxShadow:
                    isModalPreview || isSelected
                        ? "0 4px 12px rgba(128, 0, 0, 0.25)"
                        : "none",
                opacity: isModalPreview || isSelected ? 1 : 0.85,
                pageBreakInside: "avoid",
                position: "relative",
                cursor: isModalPreview ? "default" : "pointer",
                transition: "all 0.15s ease"
            }}
        >
            {/* Selection Badge */}
            {!isModalPreview && (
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
                        fontWeight: "bold"
                    }}
                >
                    {isSelected ? (
                        <>
                            <FaCheck size={10} /> Selected
                        </>
                    ) : (
                        "Click to Select"
                    )}
                </div>
            )}

            {/* Header */}
            <div
                style={{
                    background: "linear-gradient(90deg, #800000 0%, #4a0000 100%)",
                    padding: "4px 8px",
                    display: "flex",
                    alignItems: "center",
                    gap: "6px",
                    minHeight: "36px"
                }}
            >
                {schoolLogoUrl && (
                    <img
                        src={schoolLogoUrl}
                        alt="School Logo"
                        style={{
                            width: "26px",
                            height: "26px",
                            objectFit: "contain",
                            borderRadius: "3px",
                            background: "#fff",
                            padding: "1px",
                            flexShrink: 0
                        }}
                    />
                )}

                <div style={{ flex: 1, overflow: "hidden", lineHeight: "1.1" }}>
                    <div
                        style={{
                            fontWeight: "bold",
                            fontSize: "10.5px",
                            color: "#ffd700",
                            textTransform: "uppercase",
                            wordBreak: "break-word",
                            display: "-webkit-box",
                            WebkitLineClamp: 2,
                            WebkitBoxOrient: "vertical",
                            overflow: "hidden"
                        }}
                    >
                        {"SHEIKH TAIS ACADEMY PRIMARY"}
                    </div>

                    {schoolMotto && (
                        <div
                            style={{
                                fontSize: "10.5px",
                                color: "#fff59d",
                                whiteSpace: "nowrap",
                                overflow: "hidden",
                                textOverflow: "ellipsis"
                            }}
                        >
                            {schoolMotto}
                        </div>
                    )}
                </div>
            </div>

            {/* Card Body */}
            <div
                style={{
                    display: "flex",
                    gap: "8px",
                    alignItems: "center",
                    padding: "0 8px",
                    margin: "2px 0"
                }}
            >
                <img
                    src={
                        pupil.userPhotoUrl ||
                        "https://via.placeholder.com/80"
                    }
                    alt={pupil.studentName}
                    style={{
                        width: "100px",
                        height: "100px",
                        borderRadius: "5px",
                        objectFit: "cover",
                        border: "1px solid #800000",
                        flexShrink: 0
                    }}
                />

                <div
                    style={{
                        fontSize: "10px",
                        lineHeight: "1.3",
                        flex: 1,
                        overflow: "hidden",
                        color: "#4a0000"
                    }}
                >
                    <div
                        style={{
                            fontWeight: "bold",
                            fontSize: "15px",
                            color: "#800000",
                            whiteSpace: "normal",
                            overflowWrap: "break-word"
                        }}
                    >
                        {pupil.studentName}
                    </div>

                    <div style={{ fontSize: "15px" }}>
                        <strong>ID:</strong> {pupil.registrationFormNo}
                    </div>

                    <div style={{ fontSize: "15px" }}>
                        <strong>Level:</strong> {formatClassName(pupil.class)}
                    </div>
                </div>
            </div>

            {/* Floating QR Code */}
            <div
                style={{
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
                    zIndex: 2
                }}
            >
                <QRCodeSVG
                    value={pupil.studentID || ""}
                    size={42}
                    level="M"
                    includeMargin={false}
                />
            </div>

            {/* Card Footer */}
            <div
                style={{
                    display: "flex",
                    alignItems: "center",
                    background: "linear-gradient(90deg, #800000 0%, #4a0000 100%)",
                    padding: "4px 8px",
                    minHeight: "36px",
                    paddingRight: "60px"
                }}
            >
                <div
                    style={{
                        fontSize: "10px",
                        color: "#ffd700",
                        lineHeight: "1.1",
                        overflow: "hidden"
                    }}
                >
                    {schoolAddress && (
                        <div
                            style={{
                                fontStyle: "italic",
                                fontWeight: "500",
                                whiteSpace: "nowrap",
                                overflow: "hidden",
                                textOverflow: "ellipsis"
                            }}
                        >
                            "{schoolAddress}"
                        </div>
                    )}

                    {schoolContact && (
                        <div
                            style={{
                                whiteSpace: "nowrap",
                                overflow: "hidden",
                                fontWeight: "500",
                                textOverflow: "ellipsis"
                            }}
                        >
                            Tel: {schoolContact}
                        </div>
                    )}

                    {!schoolAddress && !schoolContact && (
                        <div>Official School Pass</div>
                    )}
                </div>
            </div>

            {/* View Button */}
            {!isModalPreview && (
                <button
                    type="button"
                    className="print:hidden"
                    onClick={(e) => {
                        e.stopPropagation();
                        onView(pupil);
                    }}
                    style={{
                        position: "absolute",
                        bottom: "5px",
                        right: "5px",
                        zIndex: 5,
                        background: "#ffffff",
                        color: "#800000",
                        border: "1px solid #800000",
                        borderRadius: "4px",
                        padding: "3px 6px",
                        fontSize: "10px",
                        fontWeight: "bold",
                        cursor: "pointer",
                        display: "flex",
                        alignItems: "center",
                        gap: "4px"
                    }}
                >
                    <FaEye /> View
                </button>
            )}
        </div>
    );
};

// ---- MAIN COMPONENT ----
const PupilIDCard = () => {
    const location = useLocation();
    const modalPreviewRef = useRef(null);

    const {
        schoolId,
        schoolName,
        schoolLogoUrl,
        schoolAddress,
        schoolMotto,
        schoolContact
    } = location.state || {};

    const { user } = useAuth();
    const currentSchoolId = schoolId || user?.schoolId || "";

    const [pupils, setPupils] = useState([]);
    const [selectedClass, setSelectedClass] = useState("All");
    const [selectedAcademicYear, setSelectedAcademicYear] = useState("All");
    const [searchQuery, setSearchQuery] = useState("");
    const [selectedPupilIds, setSelectedPupilIds] = useState([]);
    const [viewingPupil, setViewingPupil] = useState(null);
    const [printTargetId, setPrintTargetId] = useState(null);
    const [isDownloading, setIsDownloading] = useState(false);

    // ---- FETCH PUPILS ----
    useEffect(() => {
        if (!currentSchoolId) return;

        const q = query(
            collection(db, "PupilsReg"),
            where("schoolId", "==", currentSchoolId)
        );

        const unsubscribe = onSnapshot(q, (snapshot) => {
            const data = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            }));

            setPupils(data);
        });

        return () => unsubscribe();
    }, [currentSchoolId]);

    // Reset print target after browser print dialog closes
    useEffect(() => {
        const handleAfterPrint = () => {
            setPrintTargetId(null);
        };

        window.addEventListener("afterprint", handleAfterPrint);
        return () => {
            window.removeEventListener("afterprint", handleAfterPrint);
        };
    }, []);

    // ---- FILTER HANDLERS ----
    const handleClassChange = (e) => {
        setSelectedClass(e.target.value);
        setSelectedPupilIds([]);
    };

    // ---- FILTER OPTIONS ----
    const classOptions = [
        "All",
        ...new Set(pupils.map(p => p.class).filter(Boolean))
    ];

    const academicYearOptions = [
        "All",
        ...new Set(pupils.map(p => p.academicYear).filter(Boolean))
    ];

    // ---- FILTER AND SORT PUPILS ----
    const filteredPupils = pupils
        .filter(p => {
            const matchesClass =
                selectedClass === "All" || p.class === selectedClass;

            const matchesYear =
                selectedAcademicYear === "All" ||
                p.academicYear === selectedAcademicYear;

            const matchesName =
                !searchQuery.trim() ||
                (p.studentName &&
                    p.studentName
                        .toLowerCase()
                        .includes(searchQuery.toLowerCase().trim()));

            return matchesClass && matchesYear && matchesName;
        })
        .sort((a, b) =>
            (a.studentName || "").localeCompare(
                b.studentName || "",
                undefined,
                { sensitivity: "base" }
            )
        );

    // ---- SELECTION HANDLERS ----
    const toggleSelectPupil = (id) => {
        setSelectedPupilIds(prev =>
            prev.includes(id)
                ? prev.filter(pId => pId !== id)
                : [...prev, id]
        );
    };

    const handleSelectAllVisible = () => {
        const visibleIds = filteredPupils.map(p => p.id);
        setSelectedPupilIds(prev =>
            Array.from(new Set([...prev, ...visibleIds]))
        );
    };

    const handleDeselectAllVisible = () => {
        const visibleIds = filteredPupils.map(p => p.id);
        setSelectedPupilIds(prev =>
            prev.filter(id => !visibleIds.includes(id))
        );
    };

    // ---- DIRECT SINGLE HIGH-RES JPG DOWNLOAD (600 DPI FOR EPSON L8050) ----
    const handleDownloadSingle = async (pupil) => {
        if (!pupil || isDownloading) return;

        try {
            setIsDownloading(true);

            // 3.55in x 2.25in at 600 DPI => 2130 x 1350 px
            const DPI = 600;
            const scale = DPI / 96; // Relative to 96px/in CSS screen units
            const width = Math.round(3.55 * DPI);
            const height = Math.round(2.25 * DPI);

            const canvas = document.createElement("canvas");
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext("2d");

            // Solid white base (JPEG does not support transparency)
            ctx.fillStyle = "#ffffff";
            ctx.fillRect(0, 0, width, height);

            // Clip to rounded card boundary
            ctx.save();
            drawRoundedRect(ctx, 0, 0, width, height, 8 * scale);
            ctx.clip();

            // Card background gradient (#fffde7 -> #fff9c4)
            const bgGrad = ctx.createLinearGradient(0, 0, width, height);
            bgGrad.addColorStop(0, "#fffde7");
            bgGrad.addColorStop(1, "#fff9c4");
            ctx.fillStyle = bgGrad;
            ctx.fillRect(0, 0, width, height);

            // Header bar gradient (#800000 -> #4a0000)
            const headerH = 38 * scale;
            const headerGrad = ctx.createLinearGradient(0, 0, width, 0);
            headerGrad.addColorStop(0, "#800000");
            headerGrad.addColorStop(1, "#4a0000");
            ctx.fillStyle = headerGrad;
            ctx.fillRect(0, 0, width, headerH);

            // Footer bar gradient
            const footerH = 38 * scale;
            const footerY = height - footerH;
            ctx.fillStyle = headerGrad;
            ctx.fillRect(0, footerY, width, footerH);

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
            ctx.textBaseline = "middle";
            ctx.fillStyle = "#ffd700";
            ctx.font = `bold ${Math.round(10.5 * scale)}px Arial, sans-serif`;
            const titleText = ("SHEIKH TAIS ACADEMY PRIMARY").toUpperCase();
            ctx.fillText(
                titleText,
                textStartX,
                schoolMotto ? 13 * scale : headerH / 2,
                width - textStartX - 8 * scale
            );

            if (schoolMotto) {
                ctx.fillStyle = "#fff59d";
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

            ctx.strokeStyle = "#800000";
            ctx.lineWidth = 1.2 * scale;
            drawRoundedRect(ctx, photoX, photoY, photoSize, photoSize, 5 * scale);
            ctx.stroke();

            // Pupil Details
            const infoX = photoX + photoSize + 10 * scale;
            const infoMaxW = width - infoX - 8 * scale;

            ctx.textBaseline = "top";
            ctx.fillStyle = "#800000";
            ctx.font = `bold ${Math.round(14.5 * scale)}px Arial, sans-serif`;

            const nameLines = wrapTextLines(ctx, pupil.studentName || "", infoMaxW);
            // Vertically position pupil details around the centre of the photo
const totalTextHeight = 65 * scale;
let currentY = photoY + (photoSize - totalTextHeight) / 2;
            const nameLineHeight = 17.5 * scale;

            nameLines.slice(0, 2).forEach((line) => {
                ctx.fillText(line, infoX, currentY, infoMaxW);
                currentY += nameLineHeight;
            });

            currentY += 4 * scale;
            ctx.fillStyle = "#4a0000";

            // ID Row
            ctx.font = `bold ${Math.round(13.5 * scale)}px Arial, sans-serif`;
            ctx.fillText("ID: ", infoX, currentY);
            const idLabelW = ctx.measureText("ID: ").width;
            ctx.font = `normal ${Math.round(13.5 * scale)}px Arial, sans-serif`;
            ctx.fillText(pupil.registrationFormNo || "", infoX + idLabelW, currentY, infoMaxW - idLabelW);

            currentY += 18 * scale;

            // Level Row
            ctx.font = `bold ${Math.round(13.5 * scale)}px Arial, sans-serif`;
            ctx.fillText("Level: ", infoX, currentY);
            const lvlLabelW = ctx.measureText("Level: ").width;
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

                ctx.strokeStyle = "rgba(0,0,0,0.18)";
                ctx.lineWidth = 0.8 * scale;
                ctx.stroke();

                ctx.drawImage(qrImg, qrX + qrPad, qrY + qrPad, qrSize, qrSize);
            }

            // Footer Text
            ctx.textBaseline = "middle";
            ctx.fillStyle = "#ffd700";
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

            // Outer maroon border
            ctx.strokeStyle = "#800000";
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

    // ---- PRINT MULTIPLE SELECTED PUPILS ----
    const handlePrintSelected = () => {
        if (selectedPupilIds.length === 0) return;

        setPrintTargetId(null);

        setTimeout(() => {
            window.print();
        }, 200);
    };

    // ---- PREVIEW CARD ----
    const handleViewPupil = (pupil) => {
        setViewingPupil(pupil);
    };

    // ---- SHARED CARD PROPS ----
    const cardProps = {
        schoolName,
        schoolLogoUrl,
        schoolMotto,
        schoolAddress,
        schoolContact
    };

    return (
        <div
            style={{
                padding: "20px",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                minHeight: "100vh",
                background: "#f3f4f6"
            }}
        >
            {/* PRINT STYLES */}
            <style>
                {`
                    @media print {
                        @page {
                            size: A4 portrait;
                            margin: 0.4in;
                        }

                        body * {
                            visibility: hidden !important;
                        }

                        .grid,
                        .grid .id-card,
                        .grid .id-card * {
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
                            width: auto !important;
                            max-width: none !important;
                        }

                        .grid.print-single .id-card:not(.print-target) {
                            display: none !important;
                        }

                        .grid:not(.print-single) .id-card.print-hidden {
                            display: none !important;
                        }

                        .print\\:hidden {
                            display: none !important;
                            visibility: hidden !important;
                        }

                        .id-card {
                            opacity: 1 !important;
                            box-shadow: none !important;
                            page-break-inside: avoid !important;
                            break-inside: avoid !important;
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

            {/* ACTION BAR */}
            <div
                className="print:hidden"
                style={{
                    width: "100%",
                    maxWidth: "1000px",
                    marginBottom: "20px",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: "15px"
                }}
            >
                <h2
                    style={{
                        fontSize: "24px",
                        fontWeight: "bold",
                        margin: 0,
                        color: "#1f2937"
                    }}
                >
                    Pupil & Staff ID Cards
                </h2>

                <div
                    style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "10px",
                        flexWrap: "wrap"
                    }}
                >
                    {/* NAME SEARCH */}
                    <div
                        style={{
                            position: "relative",
                            display: "flex",
                            alignItems: "center"
                        }}
                    >
                        <FaSearch
                            style={{
                                position: "absolute",
                                left: "10px",
                                color: "#9ca3af",
                                fontSize: "12px"
                            }}
                        />

                        <input
                            type="text"
                            placeholder="Search pupil name..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            style={{
                                padding: "8px 28px 8px 30px",
                                borderRadius: "4px",
                                border: "1px solid #ccc",
                                background: "#fff",
                                fontSize: "14px",
                                outline: "none",
                                width: "190px"
                            }}
                        />

                        {searchQuery && (
                            <FaTimes
                                onClick={() => setSearchQuery("")}
                                style={{
                                    position: "absolute",
                                    right: "10px",
                                    color: "#9ca3af",
                                    cursor: "pointer",
                                    fontSize: "12px"
                                }}
                            />
                        )}
                    </div>

                    {/* CLASS FILTER */}
                    <div
                        style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "5px"
                        }}
                    >
                        <label style={{ fontSize: "14px", fontWeight: "600" }}>
                            Class:
                        </label>

                        <select
                            value={selectedClass}
                            onChange={handleClassChange}
                            style={{
                                padding: "7px 12px",
                                borderRadius: "4px",
                                border: "1px solid #ccc",
                                background: "#fff"
                            }}
                        >
                            {classOptions.map(cls => (
                                <option key={cls} value={cls}>
                                    {cls}
                                </option>
                            ))}
                        </select>
                    </div>

                    {/* ACADEMIC YEAR FILTER */}
                    <div
                        style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "5px"
                        }}
                    >
                        <label style={{ fontSize: "14px", fontWeight: "600" }}>
                            Year:
                        </label>

                        <select
                            value={selectedAcademicYear}
                            onChange={(e) =>
                                setSelectedAcademicYear(e.target.value)
                            }
                            style={{
                                padding: "7px 12px",
                                borderRadius: "4px",
                                border: "1px solid #ccc",
                                background: "#fff"
                            }}
                        >
                            {academicYearOptions.map(year => (
                                <option key={year} value={year}>
                                    {year}
                                </option>
                            ))}
                        </select>
                    </div>

                    {/* PRINT SELECTED */}
                    <button
                        onClick={handlePrintSelected}
                        disabled={selectedPupilIds.length === 0}
                        style={{
                            padding: "9px 14px",
                            background:
                                selectedPupilIds.length > 0
                                    ? "#800000"
                                    : "#9ca3af",
                            color: "#fff",
                            border: "none",
                            borderRadius: "6px",
                            cursor:
                                selectedPupilIds.length > 0
                                    ? "pointer"
                                    : "not-allowed",
                            display: "flex",
                            alignItems: "center",
                            gap: "6px",
                            fontWeight: "600"
                        }}
                    >
                        <FaPrint />
                        Print Selected ({selectedPupilIds.length})
                    </button>
                </div>
            </div>

            {/* QUICK SELECTION TOOLBAR */}
            <div
                className="print:hidden"
                style={{
                    width: "100%",
                    maxWidth: "1000px",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: "10px",
                    marginBottom: "15px",
                    background: "#fff",
                    padding: "10px 15px",
                    borderRadius: "6px",
                    border: "1px solid #e5e7eb"
                }}
            >
                <span
                    style={{
                        fontSize: "14px",
                        fontWeight: "600",
                        color: "#4b5563"
                    }}
                >
                    Showing {filteredPupils.length} pupils |{" "}
                    <strong style={{ color: "#800000" }}>
                        {selectedPupilIds.length} Total Selected
                    </strong>
                </span>

                <div style={{ display: "flex", gap: "12px" }}>
                    <button
                        onClick={handleSelectAllVisible}
                        style={{
                            background: "none",
                            border: "none",
                            color: "#800000",
                            fontWeight: "600",
                            cursor: "pointer",
                            display: "flex",
                            alignItems: "center",
                            gap: "4px",
                            fontSize: "13px"
                        }}
                    >
                        <FaCheckSquare /> Select Visible
                    </button>

                    <button
                        onClick={handleDeselectAllVisible}
                        style={{
                            background: "none",
                            border: "none",
                            color: "#6b7280",
                            fontWeight: "600",
                            cursor: "pointer",
                            display: "flex",
                            alignItems: "center",
                            gap: "4px",
                            fontSize: "13px"
                        }}
                    >
                        <FaSquare /> Deselect Visible
                    </button>
                </div>
            </div>

            {/* ID CARDS GRID */}
            <div
                className={`grid ${printTargetId ? "print-single" : ""}`}
                style={{
                    display: "grid",
                    gridTemplateColumns: `repeat(${CARDS_PER_ROW}, ${CARD_WIDTH})`,
                    gap: GAP_BETWEEN_CARDS,
                    justifyContent: "center",
                    width: "100%",
                    maxWidth: "1000px"
                }}
            >
                {filteredPupils.length > 0 ? (
                    filteredPupils.map(pupil => {
                        const isSelected = selectedPupilIds.includes(pupil.id);
                        const isPrintTarget = printTargetId === pupil.id;

                        return (
                            <div
                                key={pupil.id}
                                className={`${
                                    !isSelected ? "print-hidden" : ""
                                } ${isPrintTarget ? "print-target" : ""}`}
                            >
                                <IDCard
                                    pupil={pupil}
                                    isSelected={isSelected}
                                    {...cardProps}
                                    onSelect={() =>
                                        toggleSelectPupil(pupil.id)
                                    }
                                    onView={handleViewPupil}
                                />
                            </div>
                        );
                    })
                ) : (
                    <div
                        className="print:hidden"
                        style={{
                            gridColumn: "1 / -1",
                            textAlign: "center",
                            color: "#6b7280",
                            padding: "40px"
                        }}
                    >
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
                        {/* MODAL HEADER */}
                        <div
                            style={{
                                width: "100%",
                                display: "flex",
                                justifyContent: "space-between",
                                alignItems: "center"
                            }}
                        >
                            <h3
                                style={{
                                    margin: 0,
                                    color: "#800000",
                                    fontSize: "18px"
                                }}
                            >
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

                        {/* PREVIEW CARD */}
                        <div
                            ref={modalPreviewRef}
                            style={{
                                overflowX: "auto",
                                maxWidth: "100%",
                                padding: "5px"
                            }}
                        >
                            <IDCard
                                pupil={viewingPupil}
                                isSelected={true}
                                isModalPreview={true}
                                {...cardProps}
                                onSelect={() => {}}
                                onView={() => {}}
                            />
                        </div>

                        {/* MODAL ACTIONS */}
                        <div
                            style={{
                                display: "flex",
                                justifyContent: "center",
                                gap: "10px",
                                flexWrap: "wrap",
                                width: "100%"
                            }}
                        >
                            <button
                                onClick={() => handleDownloadSingle(viewingPupil)}
                                disabled={isDownloading}
                                style={{
                                    padding: "10px 16px",
                                    background: isDownloading ? "#9ca3af" : "#800000",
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
                            Downloads a high-resolution 600 DPI JPG (3.55in × 2.25in) ready for your Epson L8050.
                        </small>
                    </div>
                </div>
            )}
        </div>
    );
};

export default PupilIDCard;