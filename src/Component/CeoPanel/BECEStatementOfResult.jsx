import React, { useState, useEffect, useCallback } from 'react';
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { useLocation } from "react-router-dom";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  where,
  limit,
} from "firebase/firestore";
import { db } from "../../../firebase";
import { schooldb } from "../Database/SchoolsResults";
import { toast } from "react-toastify";

const initialResultData = {
  studentName: " ......................................................................",
  indexNumber: " ................................................................",
  date: "N/A",
  schoolName: "ZADET PREPARATORY & INTERNATIONAL SECONDARY SCHOOL",
  schoolAddress: "30 Parsonage Street Kissy Freetown. Tel +23276 619002 / +23276817801",
  schoolMotto: "",
  schoolContact: "",
  email: "",
  pupilImgUrl: "/images/me.jpg",
  schoolLogoUrl: "/images/Zadet.jpg",
  core: {
    mathematics: { grade: "", remark: "" },
    languageArts: { grade: "", remark: "" },
    integratedScience: { grade: "", remark: "" },
    socialStudies: { grade: "", remark: "" },
  },
  optionalCore: {
    french: { grade: "", remark: "" },
    agricScience: { grade: "", remark: "" },
    phEducation: { grade: "", remark: "" },
    relMoralEdu: { grade: "", remark: "" },
  },
  prevocational: {
    businessStudies: { grade: "", remark: "" },
    homeEconomics: { grade: "", remark: "" },
    introductoryTech: { grade: "", remark: "" },
  },
  numPasses: "N/A",
  aggregate: "N/A",
};

const loadImage = (url) =>
  new Promise((resolve) => {
    if (!url) return resolve(null);
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });

const getImageFormat = (url = "", img = null) => {
  const lower = url.toLowerCase();
  if (lower.includes(".png") || lower.includes("image/png")) return "PNG";
  if (lower.includes(".webp") || lower.includes("image/webp")) return "WEBP";
  if (lower.includes(".jpg") || lower.includes(".jpeg") || lower.includes("image/jpeg")) return "JPEG";
  if (img?.src?.startsWith("data:image/png")) return "PNG";
  return "JPEG";
};

const BECEStatementOfResult = () => {
  const location = useLocation();
  const routeState = location.state || {};

  const [searchName, setSearchName] = useState("");
  const [resultData, setResultData] = useState(null);
  const [schoolProfile, setSchoolProfile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const data = {
    ...initialResultData,
    ...(resultData || {}),
    core: { ...initialResultData.core, ...(resultData?.core || {}) },
    optionalCore: { ...initialResultData.optionalCore, ...(resultData?.optionalCore || {}) },
    prevocational: { ...initialResultData.prevocational, ...(resultData?.prevocational || {}) },
  };

  const targetSchoolId = routeState.schoolId || resultData?.schoolId || "";

  // Fetch school profile from Firestore (matches ReportCardTermly route state + DB fallback)
  useEffect(() => {
    if (!targetSchoolId) {
      setSchoolProfile(null);
      return;
    }

    let isActive = true;

    const fetchSchoolProfile = async () => {
      try {
        const directSnap = await getDoc(doc(db, "Schools", targetSchoolId));
        if (directSnap.exists()) {
          if (isActive) setSchoolProfile(directSnap.data());
          return;
        }

        const q = query(collection(db, "Schools"), where("schoolId", "==", targetSchoolId), limit(1));
        const querySnap = await getDocs(q);
        if (!querySnap.empty && isActive) {
          setSchoolProfile(querySnap.docs[0].data());
        }
      } catch (err) {
        console.error("Failed to fetch school profile:", err);
      }
    };

    fetchSchoolProfile();

    return () => {
      isActive = false;
    };
  }, [targetSchoolId]);

  const schoolInfo = {
    schoolId: targetSchoolId,
    schoolName:
      routeState.schoolName ||
      schoolProfile?.schoolName ||
      resultData?.schoolName ||
      initialResultData.schoolName,
    schoolAddress:
      routeState.schoolAddress ||
      schoolProfile?.schoolAddress ||
      resultData?.schoolAddress ||
      initialResultData.schoolAddress,
    schoolMotto:
      routeState.schoolMotto ||
      schoolProfile?.schoolMotto ||
      resultData?.schoolMotto ||
      "",
    schoolContact:
      routeState.schoolContact ||
      schoolProfile?.schoolContact ||
      resultData?.schoolContact ||
      "",
    email:
      routeState.email ||
      schoolProfile?.email ||
      resultData?.email ||
      "",
    schoolLogoUrl:
      routeState.schoolLogoUrl ||
      schoolProfile?.schoolLogoUrl ||
      resultData?.schoolLogoUrl ||
      initialResultData.schoolLogoUrl,
  };

  const handleSearch = useCallback(
    (e) => {
      e.preventDefault();

      const nameToSearch = searchName.trim();
      if (!nameToSearch) {
        toast.warn("Please enter a student name to search.");
        return;
      }

      setLoading(true);
      setResultData(null);
      setError(null);

      try {
        const resultsRef = collection(schooldb, "BECE_Results");
        const constraints = [where("studentName", "==", nameToSearch)];

        if (schoolInfo.schoolId) {
          constraints.unshift(where("schoolId", "==", schoolInfo.schoolId));
        }

        const q = query(resultsRef, ...constraints, limit(1));

        const unsubscribe = onSnapshot(
          q,
          (snapshot) => {
            if (!snapshot.empty) {
              const foundDoc = snapshot.docs[0];
              setResultData({ id: foundDoc.id, ...foundDoc.data() });
              toast.success(`Result found for ${nameToSearch}!`);
            } else {
              setResultData(null);
              toast.error(`No result found for "${nameToSearch}".`);
            }
            setLoading(false);
            unsubscribe();
          },
          (err) => {
            console.error("Firestore Search Error:", err);
            setError("Failed to fetch data.");
            setLoading(false);
            unsubscribe();
          }
        );
      } catch (err) {
        console.error("Search Error:", err);
        setError("An unexpected error occurred during search.");
        setLoading(false);
      }
    },
    [searchName, schoolInfo.schoolId]
  );

  const SubjectRow = ({ subjectName, result }) => (
    <div className="flex justify-between border-b border-gray-300 py-1">
      <span className="w-1/2 font-medium">{subjectName}</span>
      <span className="w-1/4 text-center border-l border-r border-gray-300">
        {result?.grade || "—"}
      </span>
      <span className="w-1/4 text-center">{result?.remark || "—"}</span>
    </div>
  );

  const drawUniqueBorder = (doc) => {
    const margin = 10;
    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight() - margin;

    const outerMargin = 5;
    doc.setDrawColor(0, 51, 102);
    doc.setLineWidth(1.5);
    doc.rect(outerMargin, outerMargin, pageW - 2 * outerMargin, pageH - 2 * outerMargin, "S");

    const innerMargin = 10;
    doc.setDrawColor(150, 150, 150);
    doc.setLineWidth(0.5);
    doc.rect(innerMargin, innerMargin, pageW - 2 * innerMargin, pageH - 2 * innerMargin, "S");
  };

  const handleDownloadPDF = async () => {
    if (!resultData) {
      toast.error("Please search and load a result before downloading.");
      return;
    }

    const [logoImg, pupilImg] = await Promise.all([
      loadImage(schoolInfo.schoolLogoUrl),
      loadImage(data.pupilImgUrl),
    ]);

    const logoFormat = getImageFormat(schoolInfo.schoolLogoUrl, logoImg);
    const pupilFormat = getImageFormat(data.pupilImgUrl, pupilImg);

    const doc = new jsPDF({
      orientation: "portrait",
      unit: "mm",
      format: "a4",
    });

    const marginX = 15;
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const tableWidth = pageWidth - 2 * marginX;

    let y = 22;

    // Watermark
    if (logoImg) {
      const wmSize = 80;
      const wmX = pageWidth / 2 - wmSize / 2;
      const wmY = pageHeight / 2 - wmSize / 2 + 30;

      doc.setGState(new doc.GState({ opacity: 0.12 }));
      doc.addImage(logoImg, logoFormat, wmX, wmY, wmSize, wmSize);
      doc.setGState(new doc.GState({ opacity: 1.0 }));
    }

    // Header
    doc.setTextColor(0, 51, 102);
    doc.setFontSize(16).setFont("helvetica", "bold");
    doc.text(schoolInfo.schoolName, pageWidth / 2, y, { align: "center" });
    y += 6;

    doc.setTextColor(0, 0, 0);
    doc.setFontSize(9.5).setFont("helvetica", "normal");

    const metaLines = [
      schoolInfo.schoolAddress,
      schoolInfo.schoolMotto ? `"${schoolInfo.schoolMotto}"` : null,
      [
        schoolInfo.schoolContact ? `Tel: ${schoolInfo.schoolContact}` : null,
        schoolInfo.email ? `Email: ${schoolInfo.email}` : null,
      ]
        .filter(Boolean)
        .join(" | ") || null,
    ].filter(Boolean);

    metaLines.forEach((line) => {
      doc.text(line, pageWidth / 2, y, { align: "center" });
      y += 4.5;
    });

    doc.line(marginX, y, pageWidth - marginX, y);
    y += 4;

    // School Logo
    if (logoImg) {
      const logoSize = 24;
      const logoX = pageWidth / 2 - logoSize / 2;
      doc.addImage(logoImg, logoFormat, logoX, y, logoSize, logoSize);
      y += logoSize + 4;
    }

    // Title
    doc.setTextColor(0, 51, 102);
    doc.setFontSize(16).setFont("helvetica", "bold");
    doc.text("BASIC EDUCATION CERTIFICATE EXAMINATION (BECE)", pageWidth / 2, y + 4, {
      align: "center",
    });
    doc.setFontSize(13);
    doc.text("STATEMENT OF RESULT", pageWidth / 2, y + 11, { align: "center" });
    doc.setTextColor(0, 0, 0);
    doc.line(pageWidth / 2 - 35, y + 12.5, pageWidth / 2 + 35, y + 12.5);
    y += 22;

    // Certification + Pupil Photo
    doc.setFontSize(10).setFont("helvetica", "normal");
    const pupilImgSize = 24;
    const pupilImgX = pageWidth - marginX - pupilImgSize;

    doc.text(`Date: ${data.date || "……………………….."}`, marginX, y);
    y += 7;

    if (pupilImg) {
      doc.addImage(pupilImg, pupilFormat, pupilImgX, y - 5, pupilImgSize, pupilImgSize);
    }

    const certLines = [
      `THIS IS TO CERTIFY THAT: ${(data.studentName || "").toUpperCase()}`,
      `Index Number: ${data.indexNumber || "………………………………..."}`,
      "Took the above examination and obtained the following results:",
    ];

    certLines.forEach((line, index) => {
      doc.text(line, marginX, y + index * 7);
    });

    y += certLines.length * 7 + 4;

    // Results Table
    const tableData = [];
    const subjectMap = {
      mathematics: "1. MATHEMATICS",
      languageArts: "2. LANGUAGE ARTS",
      integratedScience: "3. INTEGRATED SCIENCE",
      socialStudies: "4. SOCIAL STUDIES",
      french: "5. FRENCH",
      agricScience: "6. AGRIC. SCIENCE",
      phEducation: "7. PH. EDUCATION",
      relMoralEdu: "REL. AND MORAL EDU.",
      businessStudies: "8. BUSINESS STUDIES",
      homeEconomics: "9. HOME ECONOMICS",
      introductoryTech: "10. INTRODUCTORY TECH.",
    };

    const addSection = (title, subjects) => {
      tableData.push([
        {
          content: title,
          colSpan: 3,
          styles: { fillColor: [240, 240, 240], fontStyle: "bold" },
        },
      ]);

      Object.keys(subjects).forEach((key) => {
        const subject = subjects[key];
        tableData.push([
          subjectMap[key] || key.toUpperCase(),
          subject?.grade || "—",
          subject?.remark || "—",
        ]);
      });
    };

    addSection("A. COMPULSORY CORE", data.core);
    addSection("B. OPTIONAL CORE", data.optionalCore);
    addSection("C. PRE-VOCATIONAL", data.prevocational);

    autoTable(doc, {
      startY: y,
      head: [["SUBJECT", "GRADE", "INTERPRETATION"]],
      body: tableData,
      theme: "grid",
      margin: { left: marginX, right: marginX },
      tableWidth,
      headStyles: {
        fillColor: [0, 51, 102],
        textColor: [255, 255, 255],
        fontStyle: "bold",
        fontSize: 10,
        halign: "center",
      },
      styles: { fontSize: 9, cellPadding: 2, fillColor: null },
      columnStyles: {
        0: { cellWidth: tableWidth * 0.55, halign: "left" },
        1: { cellWidth: tableWidth * 0.15, halign: "center", fontStyle: "bold" },
        2: { cellWidth: tableWidth * 0.3, halign: "center", fontStyle: "bold" },
      },
      didDrawPage: (hookData) => {
        y = hookData.cursor.y;
      },
    });

    y += 10;

    // Summary & Signatures
    doc.setFontSize(10).setFont("helvetica", "bold");
    doc.text(`NUMBER OF PASSES: ${data.numPasses || "……………………….."}`, marginX, y);
    doc.text(`AGGREGATE: ${data.aggregate || "…………………….."}`, pageWidth - marginX, y, {
      align: "right",
    });
    y += 10;

    doc.text("Sign of Principal: _________________________", marginX, y);
    doc.text("Sign of Proprietor: _________________________", pageWidth / 2 + 10, y);
    y += 10;

    doc.text("Date of Issue: _________________________", marginX, y);
    doc.setFontSize(9).setFont("helvetica", "bold");
    doc.setTextColor(200, 0, 0);
    doc.text("Any Alteration will render this Certificate Invalid", pageWidth - marginX, y, {
      align: "right",
    });
    doc.setTextColor(0, 0, 0);

    drawUniqueBorder(doc);

    doc.save(
      `BECE_Result_${data.indexNumber}_${(data.studentName || "Student").replace(/\s+/g, "_")}.pdf`
    );
  };

  return (
    <div className="max-w-4xl mx-auto p-8 bg-white shadow-xl border-4 border-gray-800 my-10 font-sans relative border-page">
      <form
        onSubmit={handleSearch}
        className="no-print mb-6 p-4 bg-gray-50 rounded-lg shadow-inner flex space-x-3 items-center"
      >
        <input
          type="text"
          placeholder="Enter Student Name (Exact Match)"
          value={searchName}
          onChange={(e) => setSearchName(e.target.value)}
          className="flex-1 p-2 border border-gray-300 rounded-lg focus:ring-indigo-500 focus:border-indigo-500"
          disabled={loading}
        />
        <button
          type="submit"
          className="bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-lg font-semibold shadow disabled:opacity-50"
          disabled={loading}
        >
          {loading ? "Searching..." : "🔍 Search Result"}
        </button>
      </form>

      {loading && <p className="text-center text-indigo-600 mb-4">Loading result...</p>}
      {error && <p className="text-center text-red-600 mb-4">Error: {error}</p>}

      {resultData ? (
        <>
          <div className="flex justify-center gap-4 mb-6 no-print z-10 relative">
            <button
              onClick={handleDownloadPDF}
              className="bg-red-600 hover:bg-red-700 text-white px-4 py-2 rounded-lg font-semibold shadow"
            >
              📄 Download PDF (A4)
            </button>
          </div>

          {/* Watermark */}
          <div className="absolute inset-0 flex justify-center items-center pointer-events-none z-0 opacity-10">
            <img
              src={schoolInfo.schoolLogoUrl}
              alt="Watermark Logo"
              className="w-80 h-80 object-contain"
            />
          </div>

          <div className="relative z-10">
            {/* School Header */}
            <div className="text-center mb-4">
              <h1 className="text-xl font-extrabold tracking-wider mb-1">
                {schoolInfo.schoolName}
              </h1>
              <h2 className="text-md font-bold uppercase border-b-2 border-gray-800 pb-1 inline-block">
                {schoolInfo.schoolAddress}
              </h2>
              {(schoolInfo.schoolMotto || schoolInfo.schoolContact || schoolInfo.email) && (
                <div className="text-xs text-gray-600 mt-2 space-y-0.5">
                  {schoolInfo.schoolMotto && <p className="italic">"{schoolInfo.schoolMotto}"</p>}
                  <p>
                    {[
                      schoolInfo.schoolContact ? `Tel: ${schoolInfo.schoolContact}` : null,
                      schoolInfo.email ? `Email: ${schoolInfo.email}` : null,
                    ]
                      .filter(Boolean)
                      .join(" | ")}
                  </p>
                </div>
              )}
            </div>

            {/* School Logo */}
            <div className="flex justify-center mb-6">
              <img
                src={schoolInfo.schoolLogoUrl}
                alt="School Logo"
                id="schoollogo"
                className="w-24 h-24 object-contain border p-1"
              />
            </div>

            {/* BECE Title Block */}
            <div className="text-center mb-8">
              <h1 className="text-2xl font-extrabold tracking-wider mb-1">
                BASIC EDUCATION CERTIFICATE EXAMINATION (BECE)
              </h1>
              <h2 className="text-lg font-bold uppercase border-b-2 border-gray-800 pb-1 inline-block">
                STATEMENT OF RESULT
              </h2>
            </div>

            {/* Pupil Image and Date */}
            <div className="flex justify-between items-start mb-1">
              <div className="w-8/12 text-lg">
                <p className="leading-relaxed">
                  THIS IS TO CERTIFY THAT{" "}
                  <span className="font-bold underline">
                    {(data.studentName || "").toUpperCase()}
                  </span>
                  <br />
                  Index Number:{" "}
                  <span className="font-bold underline">
                    {data.indexNumber || "………………………………..."}
                  </span>{" "}
                  Took the above examination and obtained the following results:
                </p>
              </div>

              <div className="w-auto flex flex-col items-end space-y-2">
                <img
                  src={data.pupilImgUrl}
                  alt="Pupil Photo"
                  id="pupil-img"
                  className="w-24 h-24 object-cover border-2 border-gray-500"
                />
                <div className="text-sm">
                  Date: <span className="underline">{data.date || "……………………….."}</span>
                </div>
              </div>
            </div>

            {/* Results Table */}
            <div className="border border-gray-800 p-4">
              <div className="flex justify-between font-bold text-gray-700 bg-gray-100 p-1 mb-2">
                <span className="w-1/2">SUBJECT</span>
                <span className="w-1/4 text-center border-l border-r border-gray-300">GRADE</span>
                <span className="w-1/4 text-center">INTERPRETATION</span>
              </div>

              <h3 className="text-md font-bold mt-2 mb-2">A. COMPULSORY CORE:</h3>
              <div className="ml-4">
                <SubjectRow subjectName="1. MATHEMATICS" result={data.core.mathematics} />
                <SubjectRow subjectName="2. LANGUAGE ARTS" result={data.core.languageArts} />
                <SubjectRow subjectName="3. INTEGRATED SCIENCE" result={data.core.integratedScience} />
                <SubjectRow subjectName="4. SOCIAL STUDIES" result={data.core.socialStudies} />
              </div>

              <h3 className="text-md font-bold mt-4 mb-2">B. OPTIONAL CORE:</h3>
              <div className="ml-4">
                <SubjectRow subjectName="5. FRENCH" result={data.optionalCore.french} />
                <SubjectRow subjectName="6. AGRIC. SCIENCE" result={data.optionalCore.agricScience} />
                <SubjectRow subjectName="7. PH. EDUCATION" result={data.optionalCore.phEducation} />
                <SubjectRow subjectName="REL. AND MORAL EDU." result={data.optionalCore.relMoralEdu} />
              </div>

              <h3 className="text-md font-bold mt-4 mb-2">C. PRE-VOCATIONAL:</h3>
              <div className="ml-4">
                <SubjectRow subjectName="8. BUSINESS STUDIES" result={data.prevocational.businessStudies} />
                <SubjectRow subjectName="9. HOME ECONOMICS" result={data.prevocational.homeEconomics} />
                <SubjectRow subjectName="10. INTRODUCTORY TECH." result={data.prevocational.introductoryTech} />
              </div>
            </div>

            {/* Summary */}
            <div className="flex justify-between mt-6 text-lg font-bold">
              <p>
                NUMBER OF PASSES:{" "}
                <span className="underline">{data.numPasses || "……………………….."}</span>
              </p>
              <p>
                AGGREGATE:{" "}
                <span className="underline">{data.aggregate || "…………………….."}</span>
              </p>
            </div>

            <div className="mt-12 text-center text-sm">
              <p>Signature of Principal/Head Teacher: _________________________</p>
              <p className="mt-4">Date of Issue: _________________________</p>
            </div>
          </div>
        </>
      ) : (
        <p className="text-center text-gray-500 mt-10">
          Enter a <strong>Student Name</strong> in the search bar above to load the BECE Statement of
          Result.
        </p>
      )}

      <style jsx="true">{`
        .border-page {
          position: relative;
          border: 10px double #003366;
          padding: 25px;
          box-shadow: 0 0 15px rgba(0, 0, 0, 0.2);
          background: white;
        }

        .border-page::before {
          content: "";
          position: absolute;
          top: 10px;
          bottom: 10px;
          left: 10px;
          right: 10px;
          border: 3px solid #999;
          pointer-events: none;
        }

        @media print {
          .no-print {
            display: none;
          }
          @page {
            size: A4 portrait;
            margin: 10mm;
          }
          body {
            background: #fff;
            color: #000;
          }
          .border-page {
            border: 8px double #000;
            box-shadow: none;
          }
          .border-page::before {
            border-color: #555;
          }
        }
      `}</style>
    </div>
  );
};

export default BECEStatementOfResult;