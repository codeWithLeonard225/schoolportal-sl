import React, { useState, useEffect, useRef } from "react";
import { db } from "../../../firebase";
import { collection, query, where, getDocs } from "firebase/firestore";
import { useLocation } from "react-router-dom";
import { QRCodeSVG } from "qrcode.react";
import { toast } from "react-toastify";

// Print Layout Constants
const CARDS_PER_ROW = 2;
const CARD_WIDTH = "3.375in"; // Standard CR80 ID Card Width
const GAP_BETWEEN_CARDS = "0.25in";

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

const TeacherIDCards = () => {
    const location = useLocation();
    const cardRefs = useRef({});

    const {
        schoolId: passedSchoolId,
        schoolName = "LeoTech Academy",
        schoolLogoUrl,
        schoolAddress = "123 Education Way, Academic District",
        schoolMotto = "Excellence in Education",
        schoolContact = "contact@school.edu",
    } = location.state || {};

    const schoolId = passedSchoolId || "N/A";
    const [teachers, setTeachers] = useState([]);
    const [loading, setLoading] = useState(true);
    const [downloadingId, setDownloadingId] = useState(null);

    useEffect(() => {
        if (schoolId === "N/A") {
            setLoading(false);
            return;
        }

        const fetchTeachers = async () => {
            try {
                const q = query(collection(db, "Teachers"), where("schoolId", "==", schoolId));
                const snapshot = await getDocs(q);
                const list = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
                setTeachers(list);
            } catch (err) {
                console.error("Error fetching teachers for IDs:", err);
                toast.error("Failed to load staff list.");
            } finally {
                setLoading(false);
            }
        };

        fetchTeachers();
    }, [schoolId]);

    const handlePrint = () => {
        window.print();
    };

    // ---- DIRECT SINGLE HIGH-RES JPG DOWNLOAD (600 DPI CR80) ----
    const handleDownloadSingle = async (teacher) => {
        if (!teacher || downloadingId) return;

        try {
            setDownloadingId(teacher.id);

            // 3.375in x 2.125in at 600 DPI => 2025 x 1275 px
            const DPI = 600;
            const scale = DPI / 96;
            const width = Math.round(3.375 * DPI);
            const height = Math.round(2.125 * DPI);

            const canvas = document.createElement("canvas");
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext("2d");

            // Base background
            ctx.fillStyle = "#ffffff";
            ctx.fillRect(0, 0, width, height);

            ctx.save();
            drawRoundedRect(ctx, 0, 0, width, height, 12 * scale);
            ctx.clip();

            ctx.fillStyle = "#ffffff";
            ctx.fillRect(0, 0, width, height);

            // Header bar (white with sky-400 bottom border)
            const headerH = 56 * scale;
            ctx.fillStyle = "#ffffff";
            ctx.fillRect(0, 0, width, headerH);

            ctx.strokeStyle = "#38bdf8";
            ctx.lineWidth = 2 * scale;
            ctx.beginPath();
            ctx.moveTo(0, headerH);
            ctx.lineTo(width, headerH);
            ctx.stroke();

            // Footer bar (slate-900)
            const footerH = 24 * scale;
            const footerY = height - footerH;
            ctx.fillStyle = "#0f172a";
            ctx.fillRect(0, footerY, width, footerH);

            // Load logo, staff photo, and QR code SVG from this card's ref
            const cardEl = cardRefs.current[teacher.id];
            const qrSvgEl = cardEl?.querySelector("svg");
            const [logoImg, photoImg, qrImg] = await Promise.all([
                loadImage(schoolLogoUrl),
                loadImage(teacher.userPhotoUrl),
                loadSvgAsImage(qrSvgEl, Math.round(54 * scale))
            ]);

            // Header Logo (48px x 48px scaled)
            let textStartX = 12 * scale;
            if (logoImg) {
                const logoBoxX = 12 * scale;
                const logoBoxY = (headerH - 48 * scale) / 2;
                const logoBoxSize = 48 * scale;

                ctx.save();
                drawRoundedRect(ctx, logoBoxX, logoBoxY, logoBoxSize, logoBoxSize, 4 * scale);
                ctx.clip();
                ctx.drawImage(logoImg, logoBoxX, logoBoxY, logoBoxSize, logoBoxSize);
                ctx.restore();

                textStartX = logoBoxX + logoBoxSize + 8 * scale;
            } else {
                const badgeX = 12 * scale;
                const badgeY = (headerH - 24 * scale) / 2;
                const badgeSize = 24 * scale;

                ctx.fillStyle = "#4f46e5";
                drawRoundedRect(ctx, badgeX, badgeY, badgeSize, badgeSize, 4 * scale);
                ctx.fill();

                ctx.fillStyle = "#ffffff";
                ctx.font = `bold ${Math.round(10 * scale)}px Arial, sans-serif`;
                ctx.textAlign = "center";
                ctx.textBaseline = "middle";
                ctx.fillText(schoolName.charAt(0).toUpperCase(), badgeX + badgeSize / 2, badgeY + badgeSize / 2);

                textStartX = badgeX + badgeSize + 8 * scale;
            }

            // STAFF badge on right
            const badgeText = "STAFF";
            ctx.font = `bold ${Math.round(8 * scale)}px Arial, sans-serif`;
            const badgeW = ctx.measureText(badgeText).width + 12 * scale;
            const badgeH = 16 * scale;
            const badgeRightX = width - 12 * scale - badgeW;
            const badgeRightY = (headerH - badgeH) / 2;

            ctx.fillStyle = "#4f46e5";
            drawRoundedRect(ctx, badgeRightX, badgeRightY, badgeW, badgeH, 4 * scale);
            ctx.fill();

            ctx.fillStyle = "#ffffff";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(badgeText, badgeRightX + badgeW / 2, badgeRightY + badgeH / 2);

            // School Name & Motto
            const headerTextMaxW = badgeRightX - textStartX - 8 * scale;
            ctx.textAlign = "left";
            ctx.textBaseline = "middle";
            ctx.fillStyle = "#111827";
            ctx.font = `bold ${Math.round(12 * scale)}px Arial, sans-serif`;
            ctx.fillText(
                (schoolName || "").toUpperCase(),
                textStartX,
                schoolMotto ? 20 * scale : headerH / 2,
                headerTextMaxW
            );

            if (schoolMotto) {
                ctx.fillStyle = "#111827";
                ctx.font = `italic ${Math.round(10 * scale)}px Arial, sans-serif`;
                ctx.fillText(
                    schoolMotto,
                    textStartX,
                    37 * scale,
                    headerTextMaxW
                );
            }

            // Staff Photo (1in x 1.2in at 96px/in => 96px x 115.2px scaled)
            const bodyTop = headerH;
            const bodyBottom = footerY;
            const bodyH = bodyBottom - bodyTop;

            const photoX = 10 * scale;
            const photoW = 96 * scale;
            const photoH = 115.2 * scale;
            const photoY = bodyTop + (bodyH - photoH) / 2;

            ctx.save();
            drawRoundedRect(ctx, photoX, photoY, photoW, photoH, 6 * scale);
            ctx.clip();

            if (photoImg) {
                drawCoverImage(ctx, photoImg, photoX, photoY, photoW, photoH);
            } else {
                ctx.fillStyle = "#f3f4f6";
                ctx.fillRect(photoX, photoY, photoW, photoH);
                ctx.fillStyle = "#9ca3af";
                ctx.font = `${Math.round(9 * scale)}px Arial, sans-serif`;
                ctx.textAlign = "center";
                ctx.textBaseline = "middle";
                ctx.fillText("No Photo", photoX + photoW / 2, photoY + photoH / 2);
            }
            ctx.restore();

            ctx.strokeStyle = "#d1d5db";
            ctx.lineWidth = 1 * scale;
            drawRoundedRect(ctx, photoX, photoY, photoW, photoH, 6 * scale);
            ctx.stroke();

            // QR Code Box on Right
            const qrBoxW = 62 * scale;
            const qrBoxH = 72 * scale;
            const qrBoxX = width - 10 * scale - qrBoxW;
            const qrBoxY = bodyTop + (bodyH - qrBoxH) / 2;

            ctx.fillStyle = "#f9fafb";
            drawRoundedRect(ctx, qrBoxX, qrBoxY, qrBoxW, qrBoxH, 4 * scale);
            ctx.fill();

            ctx.strokeStyle = "#e5e7eb";
            ctx.lineWidth = 1 * scale;
            ctx.stroke();

            if (qrImg) {
                const qrSize = 54 * scale;
                const qrImgX = qrBoxX + (qrBoxW - qrSize) / 2;
                const qrImgY = qrBoxY + 4 * scale;
                ctx.drawImage(qrImg, qrImgX, qrImgY, qrSize, qrSize);
            }

            ctx.fillStyle = "#6b7280";
            ctx.font = `bold ${Math.round(7 * scale)}px Arial, sans-serif`;
            ctx.textAlign = "center";
            ctx.textBaseline = "alphabetic";
            ctx.fillText("VERIFY", qrBoxX + qrBoxW / 2, qrBoxY + qrBoxH - 4 * scale);

            // Center Details & Role
            const detailX = photoX + photoW + 10 * scale;
            const detailW = qrBoxX - detailX - 10 * scale;
            const detailCenterX = detailX + detailW / 2;

            ctx.textAlign = "center";
            ctx.textBaseline = "top";

            const nameLines = wrapTextLines(ctx, teacher.teacherName || "", detailW);
            const positionText = teacher.position || "Staff";
            const posLines = wrapTextLines(ctx, positionText, detailW);

            const genderText = `Gender: ${teacher.gender || "N/A"}`;
            const phoneText = `Phone: ${teacher.phone || "N/A"}`;

            // Calculate total content height
            const nameLineHeight = 13 * scale;
            const positionLineHeight = 11 * scale;
            const genderPhoneLineHeight = 12 * scale;

            const visibleNameLines = nameLines.slice(0, 2);
            const visiblePosLines = posLines.slice(0, 2);

            const nameHeight = visibleNameLines.length * nameLineHeight;
            const positionHeight = visiblePosLines.length * positionLineHeight;

            const dividerSpacing = 9 * scale;
            const detailsHeight = 2 * genderPhoneLineHeight;

            const totalContentHeight =
                nameHeight +
                positionHeight +
                dividerSpacing +
                detailsHeight;

            // Vertically center the complete information block
            let currentY = bodyTop + (bodyH - totalContentHeight) / 2;

            // Name
            ctx.fillStyle = "#111827";
            ctx.font = `bold ${Math.round(11 * scale)}px Arial, sans-serif`;

            visibleNameLines.forEach((line) => {
                ctx.fillText(line, detailCenterX, currentY, detailW);
                currentY += nameLineHeight;
            });

            // Position
            ctx.fillStyle = "#4f46e5";
            ctx.font = `600 ${Math.round(9 * scale)}px Arial, sans-serif`;

            visiblePosLines.forEach((line) => {
                ctx.fillText(line, detailCenterX, currentY, detailW);
                currentY += positionLineHeight;
            });

            // Divider line
            currentY += 4 * scale;

            ctx.strokeStyle = "#e5e7eb";
            ctx.lineWidth = 1 * scale;
            ctx.beginPath();
            ctx.moveTo(detailX, currentY);
            ctx.lineTo(detailX + detailW, currentY);
            ctx.stroke();

            // Gender & Phone
            currentY += 5 * scale;

            ctx.fillStyle = "#4b5563";
            ctx.font = `${Math.round(8.5 * scale)}px Arial, sans-serif`;

            ctx.fillText(genderText, detailCenterX, currentY, detailW);
            currentY += genderPhoneLineHeight;

            ctx.fillText(phoneText, detailCenterX, currentY, detailW);

            // Footer Address
            ctx.textAlign = "left";
            ctx.textBaseline = "middle";
            ctx.fillStyle = "#ffffff";
            ctx.font = `${Math.round(9.5 * scale)}px Arial, sans-serif`;
            ctx.fillText(schoolAddress || "", 12 * scale, footerY + footerH / 2, width - 24 * scale);

            ctx.restore();

            // Outer border
            ctx.strokeStyle = "#d1d5db";
            ctx.lineWidth = 1.5 * scale;
            drawRoundedRect(ctx, 0.75 * scale, 0.75 * scale, width - 1.5 * scale, height - 1.5 * scale, 12 * scale);
            ctx.stroke();

            // Trigger JPG download
            const jpgDataUrl = canvas.toDataURL("image/jpeg", 1.0);
            const link = document.createElement("a");
            const safeName = (
                teacher.teacherName ||
                teacher.teacherID ||
                "staff_id_card"
            )
                .trim()
                .replace(/[^a-z0-9_-]+/gi, "_");

            link.download = `${safeName}_Staff_ID_Card.jpg`;
            link.href = jpgDataUrl;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            toast.success(`Downloaded ID card for ${teacher.teacherName || "staff member"}.`);
        } catch (err) {
            console.error("Failed to download staff ID card JPG:", err);
            toast.error("Failed to download ID card JPG.");
        } finally {
            setDownloadingId(null);
        }
    };

    if (loading) {
        return <div className="p-6 text-center font-medium text-gray-600">Loading Staff ID Cards...</div>;
    }

    return (
        <div className="p-6 min-h-screen bg-gray-100 flex flex-col items-center">
            {/* PRINT CSS OVERRIDES */}
            <style>
                {`
                    @media print {
                        body * {
                            visibility: hidden !important;
                        }

                        .cards-container, .cards-container * {
                            visibility: visible !important;
                        }

                        .cards-container {
                            position: absolute !important;
                            left: 0 !important;
                            top: 0 !important;
                            margin: 0 !important;
                            width: 100% !important;
                            display: grid !important;
                            grid-template-columns: repeat(${CARDS_PER_ROW}, ${CARD_WIDTH}) !important;
                            gap: ${GAP_BETWEEN_CARDS} !important;
                            justify-content: center !important;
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
            <div className="w-full max-w-4xl flex justify-between items-center mb-6 print:hidden">
                <div>
                    <h1 className="text-2xl font-bold text-gray-800">Staff ID Cards Generator</h1>
                    <p className="text-xs text-gray-500">{schoolName} ({teachers.length} Members Found)</p>
                </div>
                <button
                    onClick={handlePrint}
                    className="bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-2.5 rounded-lg font-semibold shadow-sm transition flex items-center gap-2"
                >
                    <span>Print All ID Cards</span> 🖨️
                </button>
            </div>

            {/* ID Cards Container */}
            <div className="cards-container grid grid-cols-1 md:grid-cols-2 gap-6 w-full max-w-4xl">
                {teachers.map((teacher) => {
                    const qrPayload = teacher.teacherID || "";
                    const isDownloadingThis = downloadingId === teacher.id;

                    return (
                        <div
                            key={teacher.id}
                            className="flex flex-col items-center gap-2 mx-auto"
                        >
                            <div
                                ref={(el) => {
                                    cardRefs.current[teacher.id] = el;
                                }}
                                className="w-[3.375in] h-[2.125in] bg-white border border-gray-300 rounded-xl shadow-md overflow-hidden flex flex-col justify-between relative print:shadow-none print:border-gray-400"
                                style={{ pageBreakInside: "avoid" }}
                            >
                                {/* Card Top Banner (School Branded) */}
                                <div className="bg-white px-3 py-0.5 flex items-center justify-between border-b-2 border-sky-400">
                                    <div className="flex items-center gap-1.5 flex-1 min-w-0">
                                        {schoolLogoUrl ? (
                                            <img
                                                src={schoolLogoUrl}
                                                alt="Logo"
                                                className="w-12 h-12 object-contain rounded flex-shrink-0"
                                            />
                                        ) : (
                                            <div className="w-6 h-6 bg-indigo-600 rounded flex items-center justify-center text-[10px] font-bold text-white flex-shrink-0">
                                                {schoolName.charAt(0)}
                                            </div>
                                        )}

                                        <div className="overflow-hidden min-w-0">
                                            <h2
                                                className="text-[12px] font-bold tracking-tight leading-none uppercase whitespace-nowrap overflow-hidden"
                                                title={schoolName}
                                            >
                                                {schoolName}
                                            </h2>

                                            <p className="text-[10px] text-gray-900 truncate leading-none italic mt-0.5">
                                                {schoolMotto}
                                            </p>
                                        </div>
                                    </div>

                                    <span className="bg-indigo-600 text-[8px] font-semibold px-1.5 py-0.5 rounded uppercase tracking-wider text-white flex-shrink-0">
                                        STAFF
                                    </span>
                                </div>

                                {/* Main Body */}
                                <div className="px-2.5 flex gap-3 items-center flex-1">
                                    {/* Staff Photo */}
                                    <div className="w-[1in] h-[1.2in] bg-gray-100 rounded-md overflow-hidden border border-gray-300 flex-shrink-0 shadow-inner">
                                        {teacher.userPhotoUrl ? (
                                            <img
                                                src={teacher.userPhotoUrl}
                                                alt={teacher.teacherName}
                                                className="w-full h-full object-cover"
                                            />
                                        ) : (
                                            <div className="flex items-center justify-center h-full text-[9px] text-gray-400 text-center p-1">
                                                No Photo
                                            </div>
                                        )}
                                    </div>

                                    {/* Details & Role */}
                                    <div className="flex-1 min-w-0 flex flex-col items-center justify-center h-[1.2in] text-center top-8">
                                        <div className="w-full">
                                            <h3 className="text-[11px] font-bold text-gray-900 leading-tight break-words line-clamp-2">
                                                {teacher.teacherName}
                                            </h3>

                                            <p className="text-[9px] text-indigo-600 font-semibold mt-0.5 leading-tight break-words line-clamp-2">
                                                {teacher.position || "Staff"}
                                            </p>
                                        </div>

                                        <div className="w-full text-[8.5px] text-gray-600 space-y-0.5 border-t pt-1 mt-1">
                                            <p className="leading-tight">
                                                <span className="font-medium text-gray-700">Gender:</span>{" "}
                                                {teacher.gender || "N/A"}
                                            </p>

                                            <p className="leading-tight">
                                                <span className="font-medium text-gray-700">Phone:</span>{" "}
                                                {teacher.phone || "N/A"}
                                            </p>
                                        </div>
                                    </div>

                                    {/* Preserved QR Code */}
                                    <div className="flex flex-col items-center justify-center bg-gray-50 p-1 rounded border border-gray-200 flex-shrink-0">
                                        <QRCodeSVG
                                            value={qrPayload}
                                            size={54}
                                            level="M"
                                        />
                                        <span className="text-[7px] font-bold text-gray-500 mt-0.5 uppercase tracking-wider">
                                            VERIFY
                                        </span>
                                    </div>
                                </div>

                                {/* Card Footer */}
                                <div className="bg-slate-900 text-white px-3 py-1 flex justify-between items-center text-[9.5px] border-t border-gray-200">
                                    <span className="truncate max-w-[100%]">{schoolAddress}</span>
                                </div>
                            </div>

                            <button
                                type="button"
                                disabled={Boolean(downloadingId)}
                                onClick={() => handleDownloadSingle(teacher)}
                                className="print:hidden bg-white hover:bg-gray-50 disabled:opacity-50 text-gray-800 border border-gray-300 px-3 py-1 rounded-md text-xs font-semibold shadow-sm transition"
                            >
                                {isDownloadingThis ? "Downloading JPG..." : "Download JPG"}
                            </button>
                        </div>
                    );
                })}

                {teachers.length === 0 && (
                    <div className="col-span-2 text-center text-gray-500 py-10 bg-white rounded-lg border border-dashed border-gray-300">
                        No staff members found matching school code: <span className="font-semibold">{schoolId}</span>
                    </div>
                )}
            </div>
        </div>
    );
};

export default TeacherIDCards;