import React, { useState, useEffect, useMemo } from "react";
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

const StaffIDCardBack = () => {
  const location = useLocation();
  const { user } = useAuth();

  const {
    schoolName,
    schoolLogoUrl,
    schoolAddress,
    schoolMotto,
    schoolContact,
  } = location.state || {};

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
  // FILTER OPTIONS & FILTERED LIST
  // =====================================================
  const classOptions = useMemo(
    () => ["All", ...new Set(pupils.map((p) => p.class).filter(Boolean))],
    [pupils]
  );

  const academicYearOptions = useMemo(
    () => [
      "All",
      ...new Set(pupils.map((p) => p.academicYear).filter(Boolean)),
    ],
    [pupils]
  );

  const filteredPupils = useMemo(
    () =>
      pupils.filter((pupil) => {
        const matchesClass =
          selectedClass === "All" || pupil.class === selectedClass;
        const matchesYear =
          selectedAcademicYear === "All" ||
          pupil.academicYear === selectedAcademicYear;
        return matchesClass && matchesYear;
      }),
    [pupils, selectedClass, selectedAcademicYear]
  );

  // =====================================================
  // PAGINATION
  // =====================================================
  const totalPages = Math.max(
    1,
    Math.ceil(filteredPupils.length / CARDS_PER_BROWSER_PAGE)
  );

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(1);
    }
  }, [currentPage, totalPages]);

  const startIndex = (currentPage - 1) * CARDS_PER_BROWSER_PAGE;
  const visiblePupils = filteredPupils.slice(
    startIndex,
    startIndex + CARDS_PER_BROWSER_PAGE
  );

  const handleNext = () => {
    if (currentPage < totalPages) setCurrentPage((p) => p + 1);
  };

  const handlePrevious = () => {
    if (currentPage > 1) setCurrentPage((p) => p - 1);
  };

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

      const DPI = 600;
      const scale = DPI / 96;
      const width = Math.round(3.55 * DPI);
      const height = Math.round(2.25 * DPI);

      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");

      // White card background
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, width, height);

      const resolvedSchoolName = (
        schoolName || "CHRIST STANDARDS SECONDARY SCHOOL"
      ).toUpperCase();

      const [bgImg, logoImg] = await Promise.all([
        loadImage("/images/Henmat.png"),
        loadImage(schoolLogoUrl),
      ]);

      // Header section
      const headerWidth = width * 0.9;
      const headerStartX = (width - headerWidth) / 2;
      const logoSize = 44 * scale;
      const headerTopPad = 6 * scale;

      ctx.textBaseline = "middle";
      ctx.font = `bold ${Math.round(11.5 * scale)}px Arial, sans-serif`;

      const titleGap = logoImg ? 6 * scale : 0;
      const maxTitleW = headerWidth - (logoImg ? logoSize + titleGap : 0);
      const titleLines = wrapTextLines(ctx, resolvedSchoolName, maxTitleW).slice(
        0,
        2
      );

      const lineH = 13 * scale;
      const totalTitleH = titleLines.length * lineH;
      const headerBlockH = Math.max(logoImg ? logoSize : 0, totalTitleH) + 6 * scale;
      const headerCenterY = headerTopPad + headerBlockH / 2;
      const headerBottomY = headerTopPad + headerBlockH;

      const measuredTitleW = Math.min(
        maxTitleW,
        Math.max(...titleLines.map((l) => ctx.measureText(l).width), 0)
      );
      const blockW = (logoImg ? logoSize + titleGap : 0) + measuredTitleW;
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
      ctx.fillStyle = "#181a1b";
      let titleY = headerCenterY - totalTitleH / 2 + lineH / 2;
      titleLines.forEach((line) => {
        ctx.fillText(line, cursorX, titleY, maxTitleW);
        titleY += lineH;
      });

      ctx.strokeStyle = "#38BDF8";
      ctx.lineWidth = 2 * scale;
      ctx.beginPath();
      ctx.moveTo(headerStartX, headerBottomY);
      ctx.lineTo(headerStartX + headerWidth, headerBottomY);
      ctx.stroke();

      // Footer section (compute height first to avoid overlap)
      const footerLines = [];
      if (schoolAddress) footerLines.push({ text: schoolAddress, italic: false });
      if (schoolContact)
        footerLines.push({ text: `Tel: ${schoolContact}`, italic: false });
      if (schoolMotto)
        footerLines.push({ text: `"${schoolMotto}"`, italic: true });

      const footerLineH = 12.5 * scale;
      const footerPadTop = 4 * scale;
      const footerPadBottom = 5 * scale;
      const footerH =
        footerLines.length > 0
          ? footerLines.length * footerLineH + footerPadTop + footerPadBottom
          : 6 * scale;
      const footerTopY = height - footerH;

      // Subtle watermark behind body area
    const bgTopPx = 110; // Increase this value (e.g., 205 or 210) to move lower

if (bgImg) {
  ctx.save();
  ctx.globalAlpha = 0.14;
  const bgW = width * 0.32;
  const bgH = height * 0.28;
  const bgX = (width - bgW) / 2;
  const bgY = bgTopPx * scale; // Top edge at bgTopPx in 96-DPI card coordinates
  ctx.drawImage(bgImg, bgX, bgY, bgW, bgH);
  ctx.restore();
}

      if (footerLines.length > 0) {
        ctx.strokeStyle = "#dddddd";
        ctx.lineWidth = 1 * scale;
        ctx.beginPath();
        ctx.moveTo(0, footerTopY);
        ctx.lineTo(width, footerTopY);
        ctx.stroke();

        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = "#555555";
        let fY = footerTopY + footerPadTop + footerLineH / 2;
        footerLines.forEach((item) => {
          ctx.font = `${item.italic ? "italic " : ""}${Math.round(
            9.5 * scale
          )}px Arial, sans-serif`;
          ctx.fillText(item.text, width / 2, fY, width - 24 * scale);
          fY += footerLineH;
        });
      }

      // Main notice message
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      const msgMaxW = width - 24 * scale;
      let msgY = headerBottomY + 6 * scale;

      ctx.fillStyle = "#1f2937";
      ctx.font = `bold ${Math.round(8.5 * scale)}px Arial, sans-serif`;
      ctx.fillText("IMPORTANT NOTICE", width / 2, msgY, msgMaxW);
      msgY += 12 * scale;

      ctx.fillStyle = "#111827";
      ctx.font = `bold ${Math.round(9.5 * scale)}px Arial, sans-serif`;
      ctx.fillText("THIS CARD REMAINS THE PROPERTY OF", width / 2, msgY, msgMaxW);
      msgY += 12.5 * scale;

      ctx.fillStyle = "#007bff";
      ctx.font = `bold ${Math.round(11 * scale)}px Arial, sans-serif`;
      const schoolLines = wrapTextLines(ctx, resolvedSchoolName, msgMaxW).slice(
        0,
        2
      );
      schoolLines.forEach((line) => {
        ctx.fillText(line, width / 2, msgY, msgMaxW);
        msgY += 12.5 * scale;
      });

      msgY += 2 * scale;
      ctx.fillStyle = "#111827";
      ctx.font = `normal ${Math.round(9.5 * scale)}px Arial, sans-serif`;
      const foundLines = wrapTextLines(
        ctx,
        "IF FOUND, PLEASE RETURN IT TO THE NEAREST POLICE STATION.",
        msgMaxW
      ).slice(0, 2);
      foundLines.forEach((line) => {
        ctx.fillText(line, width / 2, msgY, msgMaxW);
        msgY += 11.5 * scale;
      });

      // Validity dates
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

      ctx.font = `normal ${dateFontSize}px Arial, sans-serif`;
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

      ctx.font = `normal ${dateFontSize}px Arial, sans-serif`;
      ctx.fillText(issueVal, dateX, msgY);
      dateX += issueValW + gapBetweenDates;

      ctx.font = `bold ${dateFontSize}px Arial, sans-serif`;
      ctx.fillText(expiryLabel, dateX, msgY);
      dateX += expiryLabelW;

      ctx.font = `normal ${dateFontSize}px Arial, sans-serif`;
      ctx.fillText(expiryVal, dateX, msgY);

      const jpgDataUrl = canvas.toDataURL("image/jpeg", 0.95);
      const link = document.createElement("a");
      const safeName = (pupil.studentName || pupil.studentID || "id_card_back")
        .trim()
        .replace(/[^a-z0-9_-]+/gi, "_");

      link.download = `${safeName}_ID_Card_Back.jpg`;
      link.href = jpgDataUrl;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err) {
      console.error("Failed to download ID card back JPG:", err);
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
      <style>
        {`
        @media print {
          html, body {
            width: 100% !important;
            height: auto !important;
            margin: 0 !important;
            padding: 0 !important;
            background: #ffffff !important;
            overflow: visible !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }

          body * {
            visibility: hidden !important;
          }

          .id-card-back-grid,
          .id-card-back-grid * {
            visibility: visible !important;
          }

          .id-card-back-grid {
            position: static !important;
            display: grid !important;
            grid-template-columns: repeat(${CARDS_PER_ROW}, ${CARD_WIDTH}) !important;
            gap: ${GAP_BETWEEN_CARDS} !important;
            justify-content: center !important;
            align-content: start !important;
            margin: 0 auto !important;
            padding: 0 !important;
            width: auto !important;
            max-width: none !important;
          }

          .id-card-back {
            width: ${CARD_WIDTH} !important;
            height: ${CARD_HEIGHT} !important;
            box-shadow: none !important;
            break-inside: avoid !important;
            page-break-inside: avoid !important;
          }

          .print-hidden {
            display: none !important;
          }

          @page {
            size: A4 portrait;
            margin: 0.4in;
          }
        }
        `}
      </style>

      {/* ACTION BAR */}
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
        <h2 style={{ fontSize: "24px", fontWeight: "bold", margin: 0 }}>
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
          <div style={{ display: "flex", alignItems: "center", gap: "5px" }}>
            <label style={{ fontSize: "14px", fontWeight: "600" }}>Class:</label>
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

          <div style={{ display: "flex", alignItems: "center", gap: "5px" }}>
            <label style={{ fontSize: "14px", fontWeight: "600" }}>Year:</label>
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

      {/* PAGINATION */}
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

      {/* BACK ID CARDS */}
      <div
        className="id-card-back-grid"
        style={{
          display: "grid",
          gridTemplateColumns: `repeat(${CARDS_PER_ROW}, ${CARD_WIDTH})`,
          gap: GAP_BETWEEN_CARDS,
          justifyContent: "center",
          width: "100%",
          maxWidth: "800px",
        }}
      >
        {visiblePupils.length > 0 ? (
          visiblePupils.map((pupil) => {
            const isDownloadingThis = downloadingId === pupil.id;

            return (
              <div
                key={pupil.id}
                className="id-card-back"
                style={{
                  width: CARD_WIDTH,
                  height: CARD_HEIGHT,
                  boxSizing: "border-box",
                  position: "relative",
                  overflow: "hidden",
                  backgroundColor: "#fff",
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
                  className="id-card-back-bg"
                  style={{
                    position: "absolute",
                    top: "160px",
                    left: "50%",
                    transform: "translate(-50%, -50%)",
                    width: "32%",
                    height: "28%",
                    objectFit: "contain",
                    // opacity: 0.14,
                    zIndex: 0,
                    pointerEvents: "none",
                  }}
                />

                {/* SCHOOL HEADER */}
                <div
                  className="id-card-back-content"
                  style={{
                    width: "90%",
                    display: "flex",
                    position: "relative",
                    zIndex: 1,
                    alignItems: "center",
                    justifyContent: "center",
                    gap: "6px",
                    paddingTop: "4px",
                    paddingBottom: "4px",
                    borderBottom: "2px solid #38BDF8",
                  }}
                >
                  {schoolLogoUrl && (
                    <img
                      src={schoolLogoUrl}
                      alt="School Logo"
                      style={{
                        width: "44px",
                        height: "44px",
                        objectFit: "contain",
                      }}
                    />
                  )}

                  <div
                    style={{
                      fontWeight: "bold",
                      fontSize: "11.5px",
                      color: "#181a1b",
                      textTransform: "uppercase",
                      lineHeight: "1.1",
                    }}
                  >
                    {schoolName || "CHRIST STANDARDS SECONDARY SCHOOL"}
                  </div>
                </div>

                {/* MAIN MESSAGE */}
                <div
                  className="id-card-back-content"
                  style={{
                    flex: 1,
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "center",
                    alignItems: "center",
                    padding: "2px 12px",
                    position: "relative",
                    zIndex: 1,
                  }}
                >
                  <div
                    style={{
                      fontSize: "8.5px",
                      fontWeight: "bold",
                      color: "#1f2937",
                      marginBottom: "2px",
                      textTransform: "uppercase",
                    }}
                  >
                    IMPORTANT NOTICE
                  </div>

                  <div
                    style={{
                      fontSize: "9.5px",
                      fontWeight: "600",
                      lineHeight: "1.25",
                      color: "#111827",
                    }}
                  >
                    THIS CARD REMAINS THE PROPERTY OF
                  </div>

                  <div
                    style={{
                      fontSize: "11px",
                      fontWeight: "bold",
                      color: "#007bff",
                      marginTop: "2px",
                      lineHeight: "1.15",
                    }}
                  >
                    {schoolName || "CHRIST STANDARDS SECONDARY SCHOOL"}
                  </div>

                  <div
                    style={{
                      marginTop: "2px",
                      fontSize: "9.5px",
                      fontWeight: "600",
                      lineHeight: "1.2",
                      color: "#111827",
                    }}
                  >
                    IF FOUND, PLEASE RETURN IT TO THE NEAREST POLICE STATION.
                  </div>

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

                {/* CONTACT / FOOTER */}
                <div
                  className="id-card-back-content"
                  style={{
                    width: "100%",
                    borderTop: "1px solid #ddd",
                    paddingTop: "2px",
                    paddingBottom: "3px",
                    fontSize: "9.5px",
                    color: "#555",
                    lineHeight: "1.25",
                    position: "relative",
                    zIndex: 1,
                  }}
                >
                  {schoolAddress && <div>{schoolAddress}</div>}
                  {schoolContact && <div>Tel: {schoolContact}</div>}
                  {schoolMotto && (
                    <div style={{ fontStyle: "italic", marginTop: "1px" }}>
                      &ldquo;{schoolMotto}&rdquo;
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
                    color: "#1f2937",
                    border: "1px solid #d1d5db",
                    borderRadius: "4px",
                    padding: "2px 6px",
                    fontSize: "9.5px",
                    fontWeight: "600",
                    cursor: downloadingId ? "not-allowed" : "pointer",
                    display: "flex",
                    alignItems: "center",
                    gap: "4px",
                    boxShadow: "0 1px 2px rgba(0,0,0,0.1)",
                  }}
                >
                  <FaDownload size={9} />
                  {isDownloadingThis ? "Saving..." : "JPG"}
                </button>
              </div>
            );
          })
        ) : (
          <div>No pupils found.</div>
        )}
      </div>
    </div>
  );
};

export default StaffIDCardBack;