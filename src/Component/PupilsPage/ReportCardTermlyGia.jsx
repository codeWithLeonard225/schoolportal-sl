import React, { useState, useEffect, useMemo } from "react";
import { db } from "../../../firebase";
import { schooldb } from "../Database/SchoolsResults";
import { getDocs, collection, query, where, onSnapshot } from "firebase/firestore";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { useLocation } from "react-router-dom";

import {
  getTermScores,
  calculateSubjectRanks,
  calculateSubjectAnnualRanks,
  calculateOverallMetrics,
} from "../Utilis/ResultCalculators";

// Ensure you have installed these packages:
// npm install jspdf jspdf-autotable

const TERM_TESTS = {
  "Term 1": ["Term 1 T1", "Term 1 T2"],
  "Term 2": ["Term 2 T1", "Term 2 T2"],
  "Term 3": ["Term 3 T1", "Term 3 T2"],
};

const normalizeSubject = (s) => (s || "").trim();
const normalizeClassName = (s) => (s || "").trim().toLowerCase();

const sanitizeFileName = (name) =>
  (name || "Report").replace(/[\\/:*?"<>|]/g, "_");

const getImageFormat = (url = "") => {
  const lower = url.toLowerCase();
  if (lower.includes(".jpg") || lower.includes(".jpeg") || lower.startsWith("data:image/jpeg")) {
    return "JPEG";
  }
  if (lower.includes(".webp") || lower.startsWith("data:image/webp")) {
    return "WEBP";
  }
  return "PNG";
};

const ReportCardTermly = () => {
  const [academicYear, setAcademicYear] = useState("");
  const [academicYears, setAcademicYears] = useState([]);
  const [selectedClass, setSelectedClass] = useState("");
  const [availableClasses, setAvailableClasses] = useState([]);
  const [selectedPupil, setSelectedPupil] = useState("");
  const [pupils, setPupils] = useState([]);
  const [classGradesData, setClassGradesData] = useState([]);
  const [pupilGradesData, setPupilGradesData] = useState([]);
  const [loading, setLoading] = useState(false);
  const [downloadingAll, setDownloadingAll] = useState(false);
  const [selectedTerm, setSelectedTerm] = useState("Term 1");
  const location = useLocation();
  const [classesCache, setClassesCache] = useState([]);
  const [totalPupilsInClass, setTotalPupilsInClass] = useState(0);

  const {
    schoolId,
    schoolName,
    schoolLogoUrl,
    schoolAddress,
    schoolMotto,
    schoolContact,
    email,
  } = location.state || {};

  // Helper to identify Nursery 3 (100-mark scale, pass >= 50)
  const isNursery3 = (trimmed) => {
    const lower = trimmed.toLowerCase();
    return lower.startsWith("nursery 3") || lower.startsWith("nur 3");
  };

  // Helper to identify Nursery 1 & 2 (50-mark scale, pass >= 25)
  const isNursery1Or2 = (trimmed) => {
    const lower = trimmed.toLowerCase();
    return (
      !isNursery3(trimmed) &&
      (lower.startsWith("nursery") || lower.startsWith("nur"))
    );
  };

  // Dynamic passing threshold based on class prefix
  const getPassingThreshold = (className) => {
    if (!className) return 50;
    const trimmed = className.trim();

    if (isNursery1Or2(trimmed)) return 25;
    if (trimmed.startsWith("Class") || trimmed.startsWith("Prep") || isNursery3(trimmed)) {
      return 50;
    }
    if (trimmed.startsWith("JSS")) return 55;
    if (trimmed.startsWith("SSS")) return 60;
    return 50;
  };

  // Max score per subject for each class group
  const getMaxScoreForClass = (className) => {
    if (!className) return 100;
    const trimmed = className.trim();
    if (isNursery1Or2(trimmed)) return 50;
    return 100;
  };

  // Remarks evaluated strictly from meanScore (or percentage when isPercentage = true)
  const getRemark = (meanScore, className, isPercentage = false) => {
    const mean = parseFloat(meanScore);
    if (isNaN(mean)) return "N/A";

    const passThreshold = getPassingThreshold(className);
    const maxScore = isPercentage ? 100 : getMaxScoreForClass(className);

    if (mean < passThreshold) return "Fail";

    const remainingRange = Math.max(maxScore - passThreshold, 1);
    const step = remainingRange / 4;

    if (mean >= passThreshold + step * 3) return "Excellent";
    if (mean >= passThreshold + step * 2) return "Very Good";
    if (mean >= passThreshold + step) return "Credit";
    return "Pass";
  };

  // Fetch academic years and classes
  useEffect(() => {
    if (!schoolId) return;

    const q = query(
      collection(schooldb, "PupilGrades"),
      where("schoolId", "==", schoolId)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs.map((doc) => doc.data());

      const years = [...new Set(data.map((d) => d.academicYear).filter(Boolean))]
        .sort()
        .reverse();
      const classes = [...new Set(data.map((d) => d.className?.trim()).filter(Boolean))].sort();

      setAcademicYears(years);
      setAvailableClasses(classes);

      setAcademicYear((prev) => (prev && years.includes(prev) ? prev : years[0] || ""));
      setSelectedClass((prev) => (prev && classes.includes(prev) ? prev : classes[0] || ""));
    });

    return () => unsubscribe();
  }, [schoolId]);

  // Real-time Classes listener (from ClassRegistration) for numberOfSubjects
  useEffect(() => {
    if (!schoolId) {
      setClassesCache([]);
      return;
    }

    const q = query(
      collection(db, "Classes"),
      where("schoolId", "==", schoolId)
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        setClassesCache(
          snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }))
        );
      },
      (error) => {
        console.error("Error listening to Classes:", error);
      }
    );

    return () => unsubscribe();
  }, [schoolId]);

  // Count total pupils in selected class and academic year
  useEffect(() => {
    if (!academicYear || !selectedClass || !schoolId) {
      setTotalPupilsInClass(0);
      return;
    }

    const gradesRef = query(
      collection(schooldb, "PupilGrades"),
      where("academicYear", "==", academicYear),
      where("schoolId", "==", schoolId),
      where("className", "==", selectedClass)
    );

    const unsubscribe = onSnapshot(gradesRef, (snapshot) => {
      const pupilIDs = new Set();
      snapshot.docs.forEach((doc) => {
        const pupilID = doc.data().pupilID;
        if (pupilID) pupilIDs.add(pupilID);
      });
      setTotalPupilsInClass(pupilIDs.size);
    });

    return () => unsubscribe();
  }, [academicYear, selectedClass, schoolId]);

  // Fetch pupils for selected class/year
  useEffect(() => {
    if (!academicYear || !selectedClass || !schoolId) {
      setPupils([]);
      setSelectedPupil("");
      return;
    }

    let active = true;
    setSelectedPupil("");

    const gradesQuery = query(
      collection(schooldb, "PupilGrades"),
      where("schoolId", "==", schoolId),
      where("academicYear", "==", academicYear),
      where("className", "==", selectedClass)
    );

    const unsubscribe = onSnapshot(gradesQuery, async (snapshot) => {
      try {
        const pupilIDs = [
          ...new Set(snapshot.docs.map((doc) => doc.data().pupilID).filter(Boolean)),
        ];

        const pupilProfiles = await Promise.all(
          pupilIDs.map(async (studentID) => {
            const pupilQuery = query(
              collection(db, "PupilsReg"),
              where("schoolId", "==", schoolId),
              where("studentID", "==", studentID)
            );
            const pupilSnapshot = await getDocs(pupilQuery);
            if (!pupilSnapshot.empty) {
              return { ...pupilSnapshot.docs[0].data(), studentID };
            }
            return { studentID, studentName: `Pupil ${studentID}` };
          })
        );

        if (!active) return;

        pupilProfiles.sort((a, b) =>
          (a.studentName || "").localeCompare(b.studentName || "")
        );

        setPupils(pupilProfiles);
        setSelectedPupil((prev) =>
          pupilProfiles.some((p) => p.studentID === prev)
            ? prev
            : pupilProfiles[0]?.studentID || ""
        );
      } catch (error) {
        console.error("Error fetching pupil profiles:", error);
        if (!active) return;
        setPupils([]);
        setSelectedPupil("");
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [academicYear, selectedClass, schoolId]);

  // Fetch grades for class
  useEffect(() => {
    if (!academicYear || !selectedClass || !schoolId) {
      setClassGradesData([]);
      return;
    }
    const q = query(
      collection(schooldb, "PupilGrades"),
      where("academicYear", "==", academicYear),
      where("schoolId", "==", schoolId),
      where("className", "==", selectedClass)
    );
    const unsubscribe = onSnapshot(q, (snapshot) => {
      if (snapshot.empty) {
        setClassGradesData([]);
        return;
      }
      setClassGradesData(snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() })));
    });
    return () => unsubscribe();
  }, [academicYear, selectedClass, schoolId]);

  // Fetch pupil grades
  useEffect(() => {
    if (!academicYear || !selectedClass || !selectedPupil || !schoolId) {
      setPupilGradesData([]);
      return;
    }

    setLoading(true);
    setPupilGradesData([]);

    const q = query(
      collection(schooldb, "PupilGrades"),
      where("academicYear", "==", academicYear),
      where("schoolId", "==", schoolId),
      where("className", "==", selectedClass),
      where("pupilID", "==", selectedPupil)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      if (snapshot.empty) {
        setPupilGradesData([]);
        setLoading(false);
        return;
      }
      setPupilGradesData(snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() })));
      setLoading(false);
    });

    return () => unsubscribe();
  }, [academicYear, selectedClass, selectedPupil, schoolId]);

  const tests = TERM_TESTS[selectedTerm] || TERM_TESTS["Term 1"];

  const matchedClassInfo = useMemo(
    () =>
      classesCache.find(
        (c) =>
          c.schoolId === schoolId &&
          normalizeClassName(c.className) === normalizeClassName(selectedClass)
      ),
    [classesCache, schoolId, selectedClass]
  );

  // Compute rows and summary metrics for any given pupil ID
  const computePupilReport = (targetStudentID, targetGrades) => {
    if (!targetStudentID || !targetGrades || targetGrades.length === 0) {
      return {
        reportRows: [],
        totalMarks: 0,
        overallPercentage: 0,
        overallRank: "—",
        subjectDivisor: 0,
      };
    }

    const normalizedClassGrades = classGradesData.map((d) => ({
      ...d,
      subject: normalizeSubject(d.subject),
    }));

    const termGrades = normalizedClassGrades.filter((d) => tests.includes(d.test));
    const pupilIDs = [...new Set(normalizedClassGrades.map((d) => d.pupilID).filter(Boolean))];
    const uniqueSubjects = [
      ...new Set(termGrades.map((d) => d.subject).filter(Boolean)),
    ].sort();

    if (uniqueSubjects.length === 0) {
      return {
        reportRows: [],
        totalMarks: 0,
        overallPercentage: 0,
        overallRank: "—",
        subjectDivisor: 0,
      };
    }

    const parsedRegisteredCount = Number(matchedClassInfo?.numberOfSubjects);
    const registeredSubjectCount =
      Number.isFinite(parsedRegisteredCount) && parsedRegisteredCount > 0
        ? parsedRegisteredCount
        : null;

    const subjectRanks = calculateSubjectRanks(
      normalizedClassGrades,
      pupilIDs,
      uniqueSubjects
    );

    const annualSubjectRanks = calculateSubjectAnnualRanks(
      normalizedClassGrades,
      pupilIDs,
      uniqueSubjects
    );

    const metrics = calculateOverallMetrics(
      normalizedClassGrades,
      pupilIDs,
      uniqueSubjects,
      targetStudentID,
      "auto",
      registeredSubjectCount
    );

    const rows = uniqueSubjects.map((subject) => {
      const scores = getTermScores(
        normalizedClassGrades,
        targetStudentID,
        subject,
        selectedTerm
      );

      return {
        subject,
        test1: scores.t1 ?? "",
        test2: scores.t2 ?? "",
        mean: scores.mean ?? "",
        rank: subjectRanks[`${subject}_${selectedTerm}`]?.[targetStudentID] ?? "—",
        annualRank: annualSubjectRanks[subject]?.[targetStudentID] ?? "—",
      };
    });

    return {
      reportRows: rows,
      totalMarks: metrics.termSummaries[selectedTerm]?.total || 0,
      overallPercentage: metrics.termSummaries[selectedTerm]?.percentage || 0,
      overallRank: metrics.termSummaries[selectedTerm]?.rank || "—",
      subjectDivisor: registeredSubjectCount || uniqueSubjects.length,
    };
  };

  const { reportRows, totalMarks, overallPercentage, overallRank, subjectDivisor } = useMemo(
    () => computePupilReport(selectedPupil, pupilGradesData),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [classGradesData, pupilGradesData, selectedPupil, selectedClass, selectedTerm, matchedClassInfo]
  );

  const pupilInfo = pupils.find((p) => p.studentID === selectedPupil);

  const getGradeColor = (val) => {
    const grade = Number(val);
    if (isNaN(grade) || val === "") return "text-slate-700";
    return grade >= getPassingThreshold(selectedClass)
      ? "text-blue-600 font-semibold"
      : "text-red-600 font-semibold";
  };

  const getRemarkBadgeColor = (remark) => {
    if (remark === "Excellent" || remark === "Very Good") {
      return "bg-emerald-50 text-emerald-700";
    }
    if (remark === "Fail") return "bg-rose-50 text-rose-700";
    return "bg-slate-100 text-slate-700";
  };

  const loadImage = (url) =>
    new Promise((resolve) => {
      if (!url) return resolve(null);
      const img = new Image();
      img.src = url;
      img.crossOrigin = "anonymous";
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
    });

  // Reusable PDF builder for a single pupil
  const buildReportCardPdf = async (targetPupil, targetPupilGrades) => {
    const {
      reportRows: rows,
      totalMarks: marks,
      overallPercentage: percentage,
      overallRank: rank,
    } = computePupilReport(targetPupil.studentID, targetPupilGrades);

    const doc = new jsPDF({ orientation: "portrait", unit: "pt", format: "A4" });
    const logo = await loadImage(schoolLogoUrl);
    const logoFormat = getImageFormat(schoolLogoUrl);

    let y = 35;
    const pageWidth = doc.internal.pageSize.getWidth();

    doc.setFillColor(79, 70, 229);
    doc.rect(40, y - 5, pageWidth - 80, 4, "F");
    y += 20;

    doc.setFont("Helvetica", "bold");
    doc.setFontSize(22);
    doc.setTextColor(30, 41, 59);
    doc.text(schoolName || "Unknown School", pageWidth / 2, y, { align: "center" });
    y += 15;

    if (logo) {
      doc.addImage(logo, logoFormat, 45, y, 65, 65);
    }

    doc.setFont("Helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139);

    const details = [
      schoolAddress || "Address not found",
      schoolMotto ? `"${schoolMotto}"` : null,
      schoolContact ? `Contact: ${schoolContact}` : null,
      email ? `Email: ${email}` : null,
    ].filter(Boolean);

    details.forEach((line, index) => {
      doc.text(line, pageWidth / 2, y + index * 14, { align: "center" });
    });

    const rightX = pageWidth - 110;
    if (logo) {
      doc.setFillColor(241, 245, 249);
      doc.rect(rightX - 2, y - 2, 69, 69, "F");
      doc.addImage(logo, logoFormat, rightX, y, 65, 65);
    }

    y += 80;

    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(1);
    doc.line(40, y, pageWidth - 40, y);
    y += 20;

    doc.setFillColor(248, 250, 252);
    doc.rect(40, y, pageWidth - 80, 48, "F");
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.5);
    doc.rect(40, y, pageWidth - 80, 48, "S");

    doc.setFontSize(9.5);
    doc.setTextColor(100, 116, 139);
    doc.setFont("Helvetica", "bold");
    doc.text("PUPIL NAME:", 55, y + 18);
    doc.text("STUDENT ID:", 55, y + 36);

    doc.setFont("Helvetica", "normal");
    doc.setTextColor(30, 41, 59);
    doc.text((targetPupil.studentName || targetPupil.studentID).toUpperCase(), 140, y + 18);
    doc.text(targetPupil.studentID, 140, y + 36);

    doc.setFont("Helvetica", "bold");
    doc.setTextColor(100, 116, 139);
    doc.text("CLASS / YEAR:", pageWidth / 2 + 30, y + 18);
    doc.text("TERM / CYCLE:", pageWidth / 2 + 30, y + 36);

    doc.setFont("Helvetica", "normal");
    doc.setTextColor(30, 41, 59);
    doc.text(`${selectedClass || "N/A"} | ${academicYear}`, pageWidth / 2 + 130, y + 18);
    doc.text(selectedTerm, pageWidth / 2 + 130, y + 36);

    y += 75;

    const tableData = rows.map((r) => [
      r.subject,
      r.test1,
      r.test2,
      r.mean,
      r.rank,
      getRemark(r.mean, selectedClass, false),
    ]);

    const pdfHeaders = [
      "Subject Structure",
      tests[0]?.split(" ")[2] || "T1",
      tests[1]?.split(" ")[2] || "T2",
      "Mean",
      "Rank",
      "Remark",
    ];

    const classPassingThreshold = getPassingThreshold(selectedClass);

    autoTable(doc, {
      startY: y,
      head: [pdfHeaders],
      body: tableData,
      theme: "striped",
      styles: { halign: "center", fontSize: 9.5, font: "Helvetica" },
      headStyles: { fillColor: [79, 70, 229], textColor: 255, fontStyle: "bold" },
      margin: { left: 40, right: 40 },
      columnStyles: {
        0: { halign: "left", fontStyle: "bold", cellWidth: 150 },
        5: { halign: "center", fontStyle: "bold", cellWidth: 80 },
      },
      didParseCell: (data) => {
        const gradeColumns = [1, 2, 3];
        if (gradeColumns.includes(data.column.index) && data.cell.section === "body") {
          const grade = Number(data.cell.text[0]);
          if (!isNaN(grade) && data.cell.text[0] !== "") {
            data.cell.styles.textColor =
              grade >= classPassingThreshold ? [37, 99, 235] : [244, 63, 94];
            data.cell.styles.fontStyle = "bold";
          }
        }

        if (data.column.index === 4 && data.cell.section === "body") {
          data.cell.styles.textColor = [244, 63, 94];
          data.cell.styles.fontStyle = "bold";
        }

        if (data.column.index === 5 && data.cell.section === "body") {
          const remarkText = data.cell.text[0];
          if (remarkText === "Excellent" || remarkText === "Very Good") {
            data.cell.styles.textColor = [16, 185, 129];
          } else if (remarkText === "Fail") {
            data.cell.styles.textColor = [244, 63, 94];
          } else {
            data.cell.styles.textColor = [71, 85, 105];
          }
        }
      },
    });

    let currentY = doc.lastAutoTable.finalY + 20;

    doc.setFillColor(248, 250, 252);
    doc.rect(40, currentY, pageWidth / 2 - 50, 95, "F");
    doc.rect(40, currentY, pageWidth / 2 - 50, 95, "S");

    doc.setTextColor(79, 70, 229);
    doc.setFont("Helvetica", "bold");
    doc.setFontSize(10);
    doc.text("ACADEMIC PERFORMANCE SUMMARY", 50, currentY + 18);

    doc.setTextColor(30, 41, 59);
    doc.setFont("Helvetica", "normal");
    doc.text("Total Aggregated Marks:", 50, currentY + 38);
    doc.text("Average Percentage:", 50, currentY + 54);
    doc.text("Overall Class Position:", 50, currentY + 70);
    doc.text("Academic Remark:", 50, currentY + 86);

    doc.setFont("Helvetica", "bold");
    doc.setTextColor(79, 70, 229);
    doc.text(`${marks}`, pageWidth / 2 - 45, currentY + 38, { align: "right" });
    doc.text(`${percentage}%`, pageWidth / 2 - 45, currentY + 54, { align: "right" });
    doc.text(`${rank}`, pageWidth / 2 - 45, currentY + 70, { align: "right" });

    const printedRemark = getRemark(percentage, selectedClass, true);
    if (printedRemark === "Excellent" || printedRemark === "Very Good") {
      doc.setTextColor(16, 185, 129);
    } else if (printedRemark === "Fail") {
      doc.setTextColor(244, 63, 94);
    } else {
      doc.setTextColor(30, 41, 59);
    }
    doc.text(printedRemark, pageWidth / 2 - 45, currentY + 86, { align: "right" });

    const rightBoxX = pageWidth / 2 + 10;
    doc.setFillColor(248, 250, 252);
    doc.rect(rightBoxX, currentY, pageWidth / 2 - 50, 95, "F");
    doc.rect(rightBoxX, currentY, pageWidth / 2 - 50, 95, "S");

    doc.setTextColor(79, 70, 229);
    doc.setFont("Helvetica", "bold");
    doc.text("ATTENDANCE METRICS", rightBoxX + 10, currentY + 18);

    doc.setTextColor(30, 41, 59);
    doc.setFont("Helvetica", "normal");
    doc.text("Scheduled Days:", rightBoxX + 10, currentY + 38);
    doc.text("Days Present:", rightBoxX + 10, currentY + 54);
    doc.text("Days Absent:", rightBoxX + 10, currentY + 70);
    doc.text("Days Late:", rightBoxX + 10, currentY + 86);

    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.5);
    [38, 54, 70, 86].forEach((offset) => {
      doc.line(pageWidth - 90, currentY + offset, pageWidth - 50, currentY + offset);
    });

    currentY += 120;

    doc.setFont("Helvetica", "bold");
    doc.setTextColor(100, 116, 139);
    doc.text("TEACHER & PRINCIPAL REVIEWS", 40, currentY);
    currentY += 20;

    for (let i = 0; i < 2; i++) {
      doc.setLineWidth(0.5);
      doc.setDrawColor(203, 213, 225);
      doc.line(40, currentY + i * 20, pageWidth - 40, currentY + i * 20);
    }

    currentY += 55;

    doc.setFontSize(9.5);
    doc.setTextColor(100, 116, 139);
    doc.setFont("Helvetica", "normal");
    doc.text("_________________________________", pageWidth - 190, currentY);
    doc.text("Class Teacher / Principal's Stamp", pageWidth - 190, currentY + 15);

    return doc;
  };

  const handlePrintPDF = async () => {
    if (!pupilInfo) return;
    const doc = await buildReportCardPdf(pupilInfo, pupilGradesData);
    const safeName = sanitizeFileName(pupilInfo.studentName || pupilInfo.studentID);
    doc.save(`${safeName}_${selectedTerm}_Report.pdf`);
  };

  const handlePrintReport = async () => {
    if (!pupilInfo) return;

    const doc = await buildReportCardPdf(pupilInfo, pupilGradesData);
    const pdfBlob = doc.output("blob");
    const pdfUrl = URL.createObjectURL(pdfBlob);

    const printWindow = window.open(pdfUrl, "_blank");
    if (!printWindow) {
      URL.revokeObjectURL(pdfUrl);
      alert("Please allow pop-ups to print the report card.");
      return;
    }

    const cleanup = () => setTimeout(() => URL.revokeObjectURL(pdfUrl), 60_000);
    printWindow.onload = () => {
      printWindow.focus();
      printWindow.print();
      cleanup();
    };
  };

  const handleDownloadAllPDFs = async () => {
    if (!selectedClass || !academicYear || pupils.length === 0) return;

    setDownloadingAll(true);
    try {
      for (const p of pupils) {
        const gradesForPupil = classGradesData.filter((g) => g.pupilID === p.studentID);
        if (gradesForPupil.length === 0) continue;

        const doc = await buildReportCardPdf(p, gradesForPupil);
        const safeName = sanitizeFileName(p.studentName || p.studentID);
        doc.save(`${safeName}_${selectedClass}_${academicYear}_${selectedTerm}_Report.pdf`);

        await new Promise((resolve) => setTimeout(resolve, 250));
      }
    } finally {
      setDownloadingAll(false);
    }
  };

  const overallRemark = getRemark(overallPercentage, selectedClass, true);

  return (
    <div className="max-w-5xl mx-auto p-4 md:p-8 bg-slate-50 min-h-screen">
      {/* Settings Panel */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6 mb-6">
        <h2 className="text-xl font-bold text-slate-800 mb-4 flex items-center gap-2">
          <span className="h-6 w-1.5 bg-indigo-600 rounded-full inline-block"></span>
          Report Card Generator ({schoolName || "Administrative Center"})
        </h2>

        {/* Term Selectors */}
        <div className="flex gap-2 p-1 bg-slate-100 rounded-xl max-w-md mb-6">
          {Object.keys(TERM_TESTS).map((term) => (
            <button
              key={term}
              onClick={() => setSelectedTerm(term)}
              className={`flex-1 py-2 px-3 text-sm font-medium rounded-lg transition-all duration-200 ${
                selectedTerm === term
                  ? "bg-white text-indigo-600 shadow-sm"
                  : "text-slate-600 hover:text-slate-900 hover:bg-slate-50"
              }`}
            >
              {term}
            </button>
          ))}
        </div>

        {/* Dropdowns */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
              Academic Year
            </label>
            <select
              className="w-full border border-slate-200 rounded-lg px-3 py-2 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              value={academicYear}
              onChange={(e) => setAcademicYear(e.target.value)}
            >
              {academicYears.map((y) => (
                <option key={y}>{y}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
              Selected Class
            </label>
            <select
              className="w-full border border-slate-200 rounded-lg px-3 py-2 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              value={selectedClass}
              onChange={(e) => setSelectedClass(e.target.value)}
            >
              {availableClasses.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
              Pupil Profile
            </label>
            <select
              className="w-full border border-slate-200 rounded-lg px-3 py-2 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              value={selectedPupil}
              onChange={(e) => setSelectedPupil(e.target.value)}
            >
              {pupils.map((p) => (
                <option key={p.studentID} value={p.studentID}>
                  {p.studentName}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap justify-end gap-3 mt-6 border-t border-slate-100 pt-4">
          <button
            onClick={handleDownloadAllPDFs}
            className="bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2 rounded-xl text-sm font-semibold shadow-sm transition-colors disabled:bg-slate-300"
            disabled={loading || downloadingAll || pupils.length === 0 || classGradesData.length === 0}
          >
            {downloadingAll
              ? `Downloading All (${pupils.length})...`
              : `Download All (${selectedClass || "Class"} · ${academicYear || "Year"})`}
          </button>

          <button
            onClick={handlePrintReport}
            className="bg-blue-600 hover:bg-blue-700 text-white px-5 py-2 rounded-xl text-sm font-semibold shadow-sm transition-colors disabled:bg-slate-300"
            disabled={loading || downloadingAll || reportRows.length === 0}
          >
            Print Report Card
          </button>

          <button
            onClick={handlePrintPDF}
            className="bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-2 rounded-xl text-sm font-semibold shadow-sm transition-colors disabled:bg-slate-300"
            disabled={loading || downloadingAll || reportRows.length === 0}
          >
            Export Mock Report Card (PDF)
          </button>
        </div>
      </div>

      {/* Actual Mock Report Card View Interface */}
      {pupilInfo && (
        <div className="bg-white rounded-2xl shadow-md border border-slate-200/80 p-6 md:p-10 relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-2 bg-gradient-to-r from-indigo-500 via-purple-500 to-indigo-600"></div>

          {/* Report Card Brand Header */}
          <div className="flex flex-col md:flex-row justify-between items-center md:items-start border-b border-slate-100 pb-6 mb-6 gap-6">
            <div className="flex items-center gap-4">
              {schoolLogoUrl ? (
                <img src={schoolLogoUrl} alt="Logo" className="w-16 h-16 object-contain" />
              ) : (
                <div className="w-16 h-16 bg-slate-100 rounded-xl flex items-center justify-center text-slate-400 text-xs">
                  No Logo
                </div>
              )}
              <div>
                <h3 className="text-2xl font-bold text-slate-800">
                  {schoolName || "Unknown Institution"}
                </h3>
                <p className="text-sm text-slate-500 mt-0.5">
                  {schoolAddress || "Academic Address"}
                </p>
                {schoolMotto && (
                  <p className="text-xs italic text-slate-400 mt-1">"{schoolMotto}"</p>
                )}
              </div>
            </div>

            {/* Profile Frame */}
            <div className="flex items-center gap-4 bg-slate-50 p-3 rounded-xl border border-slate-100">
              {pupilInfo.userPhotoUrl ? (
                <img
                  src={pupilInfo.userPhotoUrl}
                  alt="Pupil Portrait"
                  className="w-16 h-16 object-cover rounded-lg border border-slate-200"
                  onError={(e) => {
                    e.target.onerror = null;
                    e.target.src = "https://via.placeholder.com/96";
                  }}
                />
              ) : (
                <div className="w-16 h-16 bg-slate-200 rounded-lg flex items-center justify-center text-slate-500 font-bold text-xs">
                  Photo
                </div>
              )}
              <div>
                <p className="text-xs uppercase tracking-wider font-semibold text-slate-400">
                  Cardholder
                </p>
                <p className="text-sm font-bold text-slate-800">{pupilInfo.studentName}</p>
                <p className="text-xs text-slate-500">ID: {pupilInfo.studentID}</p>
              </div>
            </div>
          </div>

          {/* Academic Profile Board */}
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4 bg-slate-50/50 p-4 rounded-xl border border-slate-100 mb-8">
            <div>
              <span className="block text-[10px] font-bold text-slate-400 uppercase">
                Class Stream
              </span>
              <span className="text-sm font-semibold text-slate-700">
                {selectedClass || "N/A"}
              </span>
            </div>
            <div>
              <span className="block text-[10px] font-bold text-slate-400 uppercase">
                Class Demographics
              </span>
              <span className="text-sm font-semibold text-slate-700">
                {totalPupilsInClass} Pupils
              </span>
            </div>
            <div>
              <span className="block text-[10px] font-bold text-slate-400 uppercase">
                Registered Subjects
              </span>
              <span className="text-sm font-semibold text-slate-700">
                {matchedClassInfo?.numberOfSubjects
                  ? `${matchedClassInfo.numberOfSubjects} (ClassReg)`
                  : `${subjectDivisor} (Fallback)`}
              </span>
            </div>
            <div>
              <span className="block text-[10px] font-bold text-slate-400 uppercase">
                Calendar Block
              </span>
              <span className="text-sm font-semibold text-slate-700">{academicYear}</span>
            </div>
            <div>
              <span className="block text-[10px] font-bold text-slate-400 uppercase">
                Assessment Term
              </span>
              <span className="text-sm font-semibold text-indigo-600">{selectedTerm}</span>
            </div>
          </div>

          {/* Main Grade Matrix */}
          {loading ? (
            <div className="text-center text-indigo-600 font-medium py-12">
              Fetching grade data registry...
            </div>
          ) : reportRows.length > 0 ? (
            <div>
              <div className="overflow-x-auto border border-slate-200 rounded-xl mb-6 shadow-sm">
                <table className="min-w-full text-sm text-center border-collapse">
                  <thead className="bg-slate-800 text-white">
                    <tr>
                      <th className="px-6 py-3 text-left font-medium tracking-wider">
                        Subject Detail
                      </th>
                      {tests.map((t) => (
                        <th key={t} className="px-6 py-3 font-medium tracking-wider">
                          {t.split(" ").pop()}
                        </th>
                      ))}
                      <th className="px-6 py-3 font-medium tracking-wider">Mean</th>
                      <th className="px-6 py-3 font-medium tracking-wider">Rank</th>
                      <th className="px-6 py-3 font-medium tracking-wider">Remark</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {reportRows.map((row, idx) => {
                      const meanValue = parseFloat(row.mean);
                      const subjectRemark = getRemark(meanValue, selectedClass, false);
                      return (
                        <tr key={idx} className="hover:bg-slate-50/50 transition">
                          <td className="text-left px-6 py-3.5 font-semibold text-slate-700">
                            {row.subject}
                          </td>
                          <td className={`px-6 py-3.5 ${getGradeColor(row.test1)}`}>
                            {row.test1}
                          </td>
                          <td className={`px-6 py-3.5 ${getGradeColor(row.test2)}`}>
                            {row.test2}
                          </td>
                          <td className={`px-6 py-3.5 font-bold ${getGradeColor(meanValue)}`}>
                            {isNaN(meanValue) ? row.mean : meanValue}
                          </td>
                          <td className="px-6 py-3.5 font-bold text-rose-500">{row.rank}</td>
                          <td className="px-6 py-3.5 font-medium">
                            <span
                              className={`text-xs px-2.5 py-0.5 rounded-full font-semibold ${getRemarkBadgeColor(
                                subjectRemark
                              )}`}
                            >
                              {subjectRemark}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Bottom statistics and placeholders in columns */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-8">
                {/* Academic Scores Summary Column */}
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-5">
                  <h4 className="text-xs font-bold text-indigo-600 tracking-wider uppercase mb-3">
                    Academic Index Records
                  </h4>
                  <div className="space-y-2.5">
                    <div className="flex justify-between items-center text-sm border-b border-slate-200/60 pb-2">
                      <span className="text-slate-500">Cumulative Weighted Total:</span>
                      <span className="font-bold text-slate-800">{totalMarks} Marks</span>
                    </div>
                    <div className="flex justify-between items-center text-sm border-b border-slate-200/60 pb-2">
                      <span className="text-slate-500">Weighted Average Percentage:</span>
                      <span className="font-bold text-emerald-600">{overallPercentage}%</span>
                    </div>
                    <div className="flex justify-between items-center text-sm border-b border-slate-200/60 pb-2">
                      <span className="text-slate-500">Class Standing Position:</span>
                      <span className="font-extrabold text-indigo-600 text-base">
                        {overallRank}
                      </span>
                    </div>
                    <div className="flex justify-between items-center text-sm pt-0.5">
                      <span className="text-slate-500">Academic Remark:</span>
                      <span
                        className={`font-bold uppercase tracking-wide text-xs px-2.5 py-0.5 rounded-full ${getRemarkBadgeColor(
                          overallRemark
                        )}`}
                      >
                        {overallRemark}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Simulated Attendance Fields */}
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-5">
                  <h4 className="text-xs font-bold text-slate-500 tracking-wider uppercase mb-3">
                    Institutional Attendance Tracker
                  </h4>
                  <div className="space-y-2.5">
                    <div className="flex justify-between items-center text-sm border-b border-slate-200/60 pb-2">
                      <span className="text-slate-500">Active Days Prescheduled:</span>
                      <span className="text-slate-400 italic font-mono text-xs">[Write-in Box]</span>
                    </div>
                    <div className="flex justify-between items-center text-sm border-b border-slate-200/60 pb-2">
                      <span className="text-slate-500">Days Present:</span>
                      <span className="text-slate-400 italic font-mono text-xs">[Write-in Box]</span>
                    </div>
                    <div className="flex justify-between items-center text-sm border-b border-slate-200/60 pb-2">
                      <span className="text-slate-500">Absences Marked:</span>
                      <span className="text-slate-400 italic font-mono text-xs">[Write-in Box]</span>
                    </div>
                    <div className="flex justify-between items-center text-sm">
                      <span className="text-slate-500">Late Marked:</span>
                      <span className="text-slate-400 italic font-mono text-xs">[Write-in Box]</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="text-center py-12 text-slate-400 border border-dashed border-slate-200 rounded-xl">
              No grades registered under this pupil's identifier.
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default ReportCardTermly;