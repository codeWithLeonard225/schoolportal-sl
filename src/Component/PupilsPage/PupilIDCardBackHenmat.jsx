import React, { useState, useEffect } from "react";
import { useLocation } from "react-router-dom";
import { collection, query, where, onSnapshot } from "firebase/firestore";
import { db } from "../../../firebase";
import { useAuth } from "../Security/AuthContext";
import { FaArrowLeft, FaArrowRight, FaPrint, FaDownload } from "react-icons/fa";

// =====================================================
// CARD DIMENSIONS - SAME AS FRONT
// =====================================================
const CARD_WIDTH = "3.55in";
const CARD_HEIGHT = "2.25in";
const GAP_BETWEEN_CARDS = "0.35in";

const CARDS_PER_ROW = 2;
const ROWS_PER_PAGE = 4;

const CARDS_PER_BROWSER_PAGE = CARDS_PER_ROW * ROWS_PER_PAGE; // 8

// =====================================================
// CANVAS HELPER FUNCTIONS
// =====================================================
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

const wrapTextLines = (ctx, text, maxWidth) => {
  const words = (text || "").split(/\s+/).filter(Boolean);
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

const PupilIDCardBack = () => {
  const location = useLocation();

  const {
    schoolName,
    schoolLogoUrl,
    schoolAddress,
    schoolMotto,
    schoolContact,
  } = location.state || {};

  const { user } = useAuth();

  const currentSchoolId = location.state?.schoolId || user?.schoolId || "";

  const [pupils, setPupils] = useState([]);
  const [selectedClass, setSelectedClass] = useState("All");
  const [selectedAcademicYear, setSelectedAcademicYear] = useState("All");
  const [currentPage, setCurrentPage] = useState(1);
  const [downloadingId, setDownloadingId] = useState(null);

  // =====================================================
  // FETCH PUPILS
  // =====================================================
  useEffect(() => {
    if (!currentSchoolId) return;

    const q = query(
      collection(db, "PupilsReg"),
      where("schoolId", "==", currentSchoolId)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      }));
      setPupils(data);
    });

    return () => unsubscribe();
  }, [currentSchoolId]);

  // =====================================================
  // FILTER OPTIONS
  // =====================================================
  const classOptions = [
    "All",
    ...new Set(pupils.map((p) => p.class).filter(Boolean)),
  ];

  const academicYearOptions = [
    "All",
    ...new Set(pupils.map((p) => p.academicYear).filter(Boolean)),
  ];

  // =====================================================
  // FILTER PUPILS
  // =====================================================
  const filteredPupils = pupils.filter((pupil) => {
    const matchesClass =
      selectedClass === "All" || pupil.class === selectedClass;
    const matchesYear =
      selectedAcademicYear === "All" ||
      pupil.academicYear === selectedAcademicYear;

    return matchesClass && matchesYear;
  });

  // =====================================================
  // PAGINATION
  // =====================================================
  const totalPages =
    Math.ceil(filteredPupils.length / CARDS_PER_BROWSER_PAGE) || 1;

  const startIndex = (currentPage - 1) * CARDS_PER_BROWSER_PAGE;

  const visiblePupils = filteredPupils.slice(
    startIndex,
    startIndex + CARDS_PER_BROWSER_PAGE
  );

  const handleNext = () => {
    if (currentPage < totalPages) {
      setCurrentPage(currentPage + 1);
    }
  };

  const handlePrevious = () => {
    if (currentPage > 1) {
      setCurrentPage(currentPage - 1);
    }
  };

  // =====================================================
  // PRINT
  // =====================================================
  const handlePrint = () => {
    window.print();
  };

  // =====================================================
  // DOWNLOAD SINGLE BACK CARD JPG (600 DPI)
  // =====================================================
  const handleDownloadSingle = async (pupil) => {
    if (!pupil || downloadingId) return;

    try {
      setDownloadingId(pupil.id);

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

      // Body gradient (#ffffff -> #fffde7)
      const bodyGrad = ctx.createLinearGradient(0, 0, width, height);
      bodyGrad.addColorStop(0, "#ffffff");
      bodyGrad.addColorStop(1, "#fffde7");
      ctx.fillStyle = bodyGrad;
      ctx.fillRect(0, 0, width, height);

      const resolvedSchoolName = (
        schoolName || "CHRIST STANDARDS SECONDARY SCHOOL"
      ).toUpperCase();

      const [bgImg, logoImg] = await Promise.all([
        loadImage("/images/Henmat.png"),
        loadImage(schoolLogoUrl),
      ]);

      // Background image
      if (bgImg) {
        const bgW = width * 0.5;
        const bgH = height * 0.3;
        const bgX = 100 * scale;
        const bgY = 119 * scale;
        ctx.drawImage(bgImg, bgX, bgY, bgW, bgH);
      }

      // Header section (90% width centered)
      const headerWidth = width * 0.9;
      const headerStartX = (width - headerWidth) / 2;
      const logoSize = 50 * scale;
      const headerBottomY = 66 * scale;

      ctx.textBaseline = "middle";
      ctx.font = `bold ${Math.round(10 * scale)}px Arial, sans-serif`;

      const titleGap = logoImg ? 6 * scale : 0;
      const maxTitleW = headerWidth - (logoImg ? logoSize + titleGap : 0);
      const titleLines = wrapTextLines(ctx, resolvedSchoolName, maxTitleW).slice(
        0,
        2
      );

      const lineH = 12 * scale;
      const totalTitleH = titleLines.length * lineH;
      const headerCenterY = 34 * scale;
      const blockW =
        (logoImg ? logoSize + titleGap : 0) +
        Math.min(
          maxTitleW,
          Math.max(
            ...titleLines.map((l) => ctx.measureText(l).width),
            0
          )
        );
      let cursorX = width / 2 - blockW / 2;

      if (logoImg) {
        ctx.drawImage(
          logoImg,
          cursorX,
          headerCenterY - logoSize / 2,
          logoSize,
          logoSize
        );
        cursorX += logoSize + titleGap;
      }

      ctx.textAlign = "left";
      ctx.fillStyle = "#0D47A1";
      let titleY = headerCenterY - totalTitleH / 2 + lineH / 2;
      titleLines.forEach((line) => {
        ctx.fillText(line, cursorX, titleY, maxTitleW);
        titleY += lineH;
      });

      // Header bottom border (#1E88E5)
      ctx.strokeStyle = "#1E88E5";
      ctx.lineWidth = 2 * scale;
      ctx.beginPath();
      ctx.moveTo(headerStartX, headerBottomY);
      ctx.lineTo(headerStartX + headerWidth, headerBottomY);
      ctx.stroke();

      // Footer banner (#0D47A1 -> #1A237E)
      const footerLines = [];
      if (schoolAddress)
        footerLines.push({ text: schoolAddress, color: "#fff9c4", italic: false });
      if (schoolContact)
        footerLines.push({
          text: `Tel: ${schoolContact}`,
          color: "#fff9c4",
          italic: false,
        });
      if (schoolMotto)
        footerLines.push({
          text: `"${schoolMotto}"`,
          color: "#ffffff",
          italic: true,
        });

      const footerLineH = 11 * scale;
      const footerPadY = 5 * scale;
      const footerH = Math.max(
        24 * scale,
        footerLines.length * footerLineH + footerPadY * 2
      );
      const footerTopY = height - footerH;

      const footerGrad = ctx.createLinearGradient(0, footerTopY, width, footerTopY);
      footerGrad.addColorStop(0, "#0D47A1");
      footerGrad.addColorStop(1, "#1A237E");
      ctx.fillStyle = footerGrad;
      ctx.fillRect(0, footerTopY, width, footerH);

      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      let fY = footerTopY + footerPadY + footerLineH / 2;
      footerLines.forEach((item) => {
        ctx.fillStyle = item.color;
        ctx.font = `${item.italic ? "italic " : ""}${Math.round(
          8 * scale
        )}px Arial, sans-serif`;
        ctx.fillText(item.text, width / 2, fY, width - 16 * scale);
        fY += footerLineH;
      });

      // Main notice message
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      let msgY = headerBottomY + 6 * scale;
      const msgMaxW = width - 24 * scale;

      ctx.fillStyle = "#1E88E5";
      ctx.font = `bold ${Math.round(8.5 * scale)}px Arial, sans-serif`;
      ctx.fillText("IMPORTANT NOTICE", width / 2, msgY, msgMaxW);
      msgY += 13 * scale;

      ctx.fillStyle = "#1A237E";
      ctx.font = `600 ${Math.round(9.5 * scale)}px Arial, sans-serif`;
      ctx.fillText(
        "THIS CARD REMAINS THE PROPERTY OF",
        width / 2,
        msgY,
        msgMaxW
      );
      msgY += 13 * scale;

      ctx.fillStyle = "#0D47A1";
      ctx.font = `bold ${Math.round(11 * scale)}px Arial, sans-serif`;
      const schoolLines = wrapTextLines(ctx, resolvedSchoolName, msgMaxW).slice(
        0,
        2
      );
      schoolLines.forEach((line) => {
        ctx.fillText(line, width / 2, msgY, msgMaxW);
        msgY += 13 * scale;
      });

      msgY += 3 * scale;
      ctx.fillStyle = "#374151";
      ctx.font = `600 ${Math.round(8.5 * scale)}px Arial, sans-serif`;
      const foundLines = wrapTextLines(
        ctx,
        "IF FOUND, PLEASE RETURN IT TO THE SCHOOL OFFICE OR THE NEAREST POLICE STATION.",
        msgMaxW
      ).slice(0, 2);
      foundLines.forEach((line) => {
        ctx.fillText(line, width / 2, msgY, msgMaxW);
        msgY += 10.5 * scale;
      });

      // Card validity dates
      msgY += 4 * scale;
      const dateFontSize = Math.round(8 * scale);
      const gapBetweenDates = 12 * scale;
      const issueLabel = "Issuing Date: ";
      const issueVal = "29/09/2026";
      const expiryLabel = "Expiry Date: ";
      const expiryVal = "18/07/2027";

      ctx.font = `bold ${dateFontSize}px Arial, sans-serif`;
      const issueLabelW = ctx.measureText(issueLabel).width;
      const expiryLabelW = ctx.measureText(expiryLabel).width;

      ctx.font = `600 ${dateFontSize}px Arial, sans-serif`;
      const issueValW = ctx.measureText(issueVal).width;
      const expiryValW = ctx.measureText(expiryVal).width;

      const totalDatesW =
        issueLabelW + issueValW + gapBetweenDates + expiryLabelW + expiryValW;
      let dateX = width / 2 - totalDatesW / 2;

      ctx.textAlign = "left";
      ctx.fillStyle = "#111827";

      ctx.font = `bold ${dateFontSize}px Arial, sans-serif`;
      ctx.fillText(issueLabel, dateX, msgY);
      dateX += issueLabelW;

      ctx.font = `600 ${dateFontSize}px Arial, sans-serif`;
      ctx.fillText(issueVal, dateX, msgY);
      dateX += issueValW + gapBetweenDates;

      ctx.font = `bold ${dateFontSize}px Arial, sans-serif`;
      ctx.fillText(expiryLabel, dateX, msgY);
      dateX += expiryLabelW;

      ctx.font = `600 ${dateFontSize}px Arial, sans-serif`;
      ctx.fillText(expiryVal, dateX, msgY);

      ctx.restore();

      // Outer border (#0D47A1)
      ctx.strokeStyle = "#0D47A1";
      ctx.lineWidth = 1.5 * scale;
      drawRoundedRect(
        ctx,
        0.75 * scale,
        0.75 * scale,
        width - 1.5 * scale,
        height - 1.5 * scale,
        8 * scale
      );
      ctx.stroke();

      // Trigger JPG download
      const jpgDataUrl = canvas.toDataURL("image/jpeg", 1.0);
      const link = document.createElement("a");
      const safeName = (
        pupil.studentName ||
        pupil.studentID ||
        "pupil_id_card_back"
      )
        .trim()
        .replace(/[^a-z0-9_-]+/gi, "_");

      link.download = `${safeName}_ID_Card_Back.jpg`;
      link.href = jpgDataUrl;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err) {
      console.error("Failed to download pupil ID card back JPG:", err);
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <div
      style={{
        padding: "20px",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        minHeight: "100vh",
        background: "#f3f4f6",
      }}
    >
      {/* =================================================
          PRINT CSS
      ================================================= */}
      <style>
        {`
        @media print {
            body * {
                visibility: hidden !important;
            }

            .id-card-back-grid,
            .id-card-back-grid * {
                visibility: visible !important;
            }

            .id-card-back-grid {
                position: absolute !important;
                left: 4.5px !important;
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

            .print-hidden {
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

      {/* =================================================
          ACTION BAR
      ================================================= */}
      <div
        className="print-hidden"
        style={{
          width: "100%",
          maxWidth: "800px",
          marginBottom: "20px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "15px",
        }}
      >
        <h2
          style={{
            fontSize: "24px",
            fontWeight: "bold",
            margin: 0,
          }}
        >
          Pupil & Staff ID Cards - Back
        </h2>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "10px",
            flexWrap: "wrap",
          }}
        >
          {/* CLASS */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "5px",
            }}
          >
            <label style={{ fontSize: "14px", fontWeight: "600" }}>
              Class:
            </label>
            <select
              value={selectedClass}
              onChange={(e) => {
                setSelectedClass(e.target.value);
                setCurrentPage(1);
              }}
              style={{
                padding: "6px 12px",
                borderRadius: "4px",
                border: "1px solid #ccc",
                background: "#fff",
              }}
            >
              {classOptions.map((cls) => (
                <option key={cls} value={cls}>
                  {cls}
                </option>
              ))}
            </select>
          </div>

          {/* ACADEMIC YEAR */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "5px",
            }}
          >
            <label style={{ fontSize: "14px", fontWeight: "600" }}>
              Year:
            </label>
            <select
              value={selectedAcademicYear}
              onChange={(e) => {
                setSelectedAcademicYear(e.target.value);
                setCurrentPage(1);
              }}
              style={{
                padding: "6px 12px",
                borderRadius: "4px",
                border: "1px solid #ccc",
                background: "#fff",
              }}
            >
              {academicYearOptions.map((year) => (
                <option key={year} value={year}>
                  {year}
                </option>
              ))}
            </select>
          </div>

          {/* PRINT */}
          <button
            onClick={handlePrint}
            style={{
              padding: "8px 16px",
              background: "#2563eb",
              color: "#fff",
              border: "none",
              borderRadius: "6px",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: "6px",
              fontWeight: "600",
            }}
          >
            <FaPrint />
            Print Back Page ({currentPage})
          </button>
        </div>
      </div>

      {/* =================================================
          PAGINATION
      ================================================= */}
      {totalPages > 1 && (
        <div
          className="print-hidden"
          style={{
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            gap: "15px",
            marginBottom: "20px",
          }}
        >
          <button
            onClick={handlePrevious}
            disabled={currentPage === 1}
            style={{
              padding: "6px 12px",
              background: "#d1d5db",
              color: "#1f2937",
              border: "none",
              borderRadius: "6px",
              cursor: currentPage === 1 ? "not-allowed" : "pointer",
              opacity: currentPage === 1 ? 0.5 : 1,
              display: "flex",
              alignItems: "center",
              gap: "5px",
            }}
          >
            <FaArrowLeft size={12} />
            Previous
          </button>

          <span style={{ fontSize: "14px", fontWeight: "600" }}>
            Page {currentPage} of {totalPages}
          </span>

          <button
            onClick={handleNext}
            disabled={currentPage === totalPages}
            style={{
              padding: "6px 12px",
              background: "#d1d5db",
              color: "#1f2937",
              border: "none",
              borderRadius: "6px",
              cursor: currentPage === totalPages ? "not-allowed" : "pointer",
              opacity: currentPage === totalPages ? 0.5 : 1,
              display: "flex",
              alignItems: "center",
              gap: "5px",
            }}
          >
            Next
            <FaArrowRight size={12} />
          </button>
        </div>
      )}

      {/* =================================================
          BACK ID CARDS GRID
      ================================================= */}
      <div
        className="id-card-back-grid"
        style={{
          display: "grid",
          gridTemplateColumns: `repeat(${CARDS_PER_ROW}, ${CARD_WIDTH})`,
          gap: GAP_BETWEEN_CARDS,
          justifyContent: "center",
        }}
      >
        {visiblePupils.map((pupil) => {
          const isDownloadingThis = downloadingId === pupil.id;

          return (
            <div
              key={pupil.id}
              style={{
                width: CARD_WIDTH,
                height: CARD_HEIGHT,
                border: "1px solid #0D47A1",
                borderRadius: "8px",
                boxSizing: "border-box",
                position: "relative",
                overflow: "hidden",
                background: "linear-gradient(135deg, #ffffff 0%, #fffde7 100%)",
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                alignItems: "center",
                textAlign: "center",
                boxShadow: "0 2px 6px rgba(0,0,0,0.12)",
                pageBreakInside: "avoid",
              }}
            >
              <img
                src="/images/Henmat.png"
                alt="ID Card Background"
                style={{
                  position: "absolute",
                  top: "137px",
                  left: "100px",
                  width: "35%",
                  height: "20%",
                  objectFit: "cover",
                  zIndex: 0,
                }}
              />

              {/* SCHOOL HEADER */}
              <div
                style={{
                  width: "90%",
                  display: "flex",
                  position: "relative",
                  zIndex: 1,
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "6px",
                  paddingTop: "1px",
                  paddingBottom: "4px",
                  borderBottom: "2px solid #1E88E5",
                }}
              >
                {schoolLogoUrl && (
                  <img
                    src={schoolLogoUrl}
                    alt="School Logo"
                    style={{
                      width: "50px",
                      height: "50px",
                      objectFit: "contain",
                    }}
                  />
                )}

                <div
                  style={{
                    fontWeight: "bold",
                    fontSize: "10px",
                    color: "#0D47A1",
                    textTransform: "uppercase",
                    lineHeight: "1.1",
                  }}
                >
                  {schoolName || "LeoTech"}
                </div>
              </div>

              {/* MAIN MESSAGE */}
              <div
                style={{
                  flex: 1,
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  padding: "0px 12px",
                  position: "relative",
                  zIndex: 1,
                }}
              >
                <div
                  style={{
                    fontSize: "8.5px",
                    fontWeight: "bold",
                    color: "#1E88E5",
                    marginBottom: "4px",
                    textTransform: "uppercase",
                    letterSpacing: "0.5px",
                  }}
                >
                  IMPORTANT NOTICE
                </div>

                <div
                  style={{
                    fontSize: "9.5px",
                    fontWeight: "600",
                    lineHeight: "1.3",
                    color: "#1A237E",
                  }}
                >
                  THIS CARD REMAINS THE PROPERTY OF
                </div>

                <div
                  style={{
                    fontSize: "11px",
                    fontWeight: "bold",
                    color: "#0D47A1",
                    marginTop: "2px",
                    lineHeight: "1.2",
                  }}
                >
                  {schoolName || "CHRIST STANDARDS SECONDARY SCHOOL"}
                </div>

                <div
                  style={{
                    marginTop: "4px",
                    fontSize: "8.5px",
                    fontWeight: "600",
                    lineHeight: "1.2",
                    color: "#374151",
                  }}
                >
                  IF FOUND, PLEASE RETURN IT TO THE SCHOOL OFFICE OR THE NEAREST POLICE STATION.
                </div>

                {/* CARD VALIDITY DATES */}
                <div
                  style={{
                    display: "flex",
                    justifyContent: "center",
                    alignItems: "center",
                    gap: "12px",
                    marginTop: "4px",
                    fontSize: "8px",
                    fontWeight: "600",
                    color: "#111827",
                  }}
                >
                  <div>
                    <span style={{ fontWeight: "bold" }}>Issuing Date:</span>{" "}
                    29/09/2026
                  </div>

                  <div>
                    <span style={{ fontWeight: "bold" }}>Expiry Date:</span>{" "}
                    18/07/2027
                  </div>
                </div>
              </div>

              {/* CONTACT / FOOTER BANNER */}
              <div
                style={{
                  width: "100%",
                  background: "linear-gradient(90deg, #0D47A1 0%, #1A237E 100%)",
                  padding: "4px 8px",
                  fontSize: "7.5px",
                  color: "#fff9c4",
                  lineHeight: "1.2",
                  position: "relative",
                  zIndex: 1,
                }}
              >
                {schoolAddress && (
                  <div
                    style={{
                      overflow: "hidden",
                      whiteSpace: "nowrap",
                      textOverflow: "ellipsis",
                    }}
                  >
                    {schoolAddress}
                  </div>
                )}
                {schoolContact && <div>Tel: {schoolContact}</div>}
                {schoolMotto && (
                  <div
                    style={{
                      fontStyle: "italic",
                      marginTop: "1px",
                      color: "#ffffff",
                    }}
                  >
                    "{schoolMotto}"
                  </div>
                )}
              </div>

              {/* DOWNLOAD SINGLE JPG BUTTON */}
              <button
                type="button"
                className="print-hidden"
                disabled={Boolean(downloadingId)}
                onClick={() => handleDownloadSingle(pupil)}
                style={{
                  position: "absolute",
                  bottom: "6px",
                  right: "6px",
                  zIndex: 5,
                  background: "#ffffff",
                  color: "#0D47A1",
                  border: "1px solid #0D47A1",
                  borderRadius: "4px",
                  padding: "2px 6px",
                  fontSize: "9px",
                  fontWeight: "bold",
                  cursor: downloadingId ? "not-allowed" : "pointer",
                  display: "flex",
                  alignItems: "center",
                  gap: "3px",
                  boxShadow: "0 1px 3px rgba(0,0,0,0.25)",
                }}
              >
                <FaDownload size={9} />
                {isDownloadingThis ? "Saving..." : "JPG"}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default PupilIDCardBack;