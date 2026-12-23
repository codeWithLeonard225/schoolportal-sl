import React, { useState, useEffect, useMemo } from "react";
import { db } from "../../../firebase";
import { schooldb } from "../Database/SchoolsResults";
import { getDocs, collection, query, where, onSnapshot } from "firebase/firestore";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { useLocation } from "react-router-dom";
import {
  getTermScores,
  calculateAnnualMean,
  calculateSubjectRanks,
  calculateSubjectAnnualRanks,
  calculateOverallMetrics,
} from "../Utilis/ResultCalculators";

const normalizeClassName = (name) => (name || "").trim().toLowerCase();

// Dynamic Passing Threshold Helper based on class prefix
const getPassingThreshold = (className) => {
  if (!className) return 50;
  const trimmed = className.trim();
  if (trimmed.startsWith("Nur") || trimmed.toLowerCase().startsWith("nursery")) {
    return 25;
  }
  if (trimmed.startsWith("Class") || trimmed.startsWith("Prep")) {
    return 50;
  }
  if (trimmed.startsWith("JSS")) {
    return 55;
  }
  if (trimmed.startsWith("SSS")) {
    return 60;
  }
  return 50;
};

const getGradeColor = (score, className) => {
  const num = parseFloat(score);
  if (isNaN(num)) return "text-slate-600";
  const threshold = getPassingThreshold(className);
  return num < threshold ? "text-rose-600 font-bold" : "text-blue-600 font-bold";
};

const getRemark = (average) => {
  const val = parseFloat(average);
  if (isNaN(val)) return "N/A";
  if (val >= 70) return "Excellent";
  if (val >= 60) return "Very Good";
  if (val >= 50) return "Credit";
  if (val >= 40) return "Pass";
  return "Fail";
};

const GeneralReportCard = () => {
  const [academicYear, setAcademicYear] = useState("");
  const [academicYears, setAcademicYears] = useState([]);
  const [selectedClass, setSelectedClass] = useState("");
  const [availableClasses, setAvailableClasses] = useState([]);
  const [selectedPupil, setSelectedPupil] = useState("");
  const [pupils, setPupils] = useState([]);
  const [classGradesData, setClassGradesData] = useState([]);
  const [pupilGradesData, setPupilGradesData] = useState([]);
  const [classesCache, setClassesCache] = useState([]);
  const [loading, setLoading] = useState(false);
  const [totalPupilsInClass, setTotalPupilsInClass] = useState(0);
  const [calculationMode, setCalculationMode] = useState("auto");

  const location = useLocation();
  const {
    schoolId,
    schoolName,
    schoolLogoUrl,
    schoolAddress,
    schoolMotto,
    schoolContact,
    email,
  } = location.state || {};

  // 1. Fetch Academic Years & Classes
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
      const classes = [
        ...new Set(data.map((d) => d.className?.trim()).filter(Boolean)),
      ].sort();

      setAcademicYears(years);
      setAvailableClasses(classes);

      setAcademicYear((prev) =>
        prev && years.includes(prev) ? prev : years[0] || ""
      );
      setSelectedClass((prev) =>
        prev && classes.includes(prev) ? prev : classes[0] || ""
      );
    });

    return () => unsubscribe();
  }, [schoolId]);

  // 2. Real-time Classes listener (from ClassRegistration) for numberOfSubjects
  useEffect(() => {
    if (!schoolId) {
      setClassesCache([]);
      return;
    }

    const q = query(collection(db, "Classes"), where("schoolId", "==", schoolId));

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

  const classInfo = useMemo(() => {
    const targetName = normalizeClassName(selectedClass);
    if (!targetName) return null;

    return (
      classesCache.find(
        (c) =>
          (!c.schoolId || !schoolId || c.schoolId === schoolId) &&
          normalizeClassName(c.className) === targetName
      ) ||
      classesCache.find((c) => normalizeClassName(c.className) === targetName) ||
      null
    );
  }, [classesCache, schoolId, selectedClass]);

  // 3. Count unique historical pupils in class
  useEffect(() => {
    if (!academicYear || !selectedClass || !schoolId) {
      setTotalPupilsInClass(0);
      return;
    }

    const q = query(
      collection(schooldb, "PupilGrades"),
      where("academicYear", "==", academicYear),
      where("schoolId", "==", schoolId),
      where("className", "==", selectedClass)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const pupilIDs = [
        ...new Set(
          snapshot.docs.map((doc) => doc.data().pupilID).filter(Boolean)
        ),
      ];

      setTotalPupilsInClass(pupilIDs.length);
    });

    return () => unsubscribe();
  }, [academicYear, selectedClass, schoolId]);

  // 4. Fetch Historical Pupils
  useEffect(() => {
    if (!academicYear || !selectedClass || !schoolId) {
      setPupils([]);
      setSelectedPupil("");
      return;
    }

    let isCancelled = false;

    const gradesQuery = query(
      collection(schooldb, "PupilGrades"),
      where("schoolId", "==", schoolId),
      where("academicYear", "==", academicYear),
      where("className", "==", selectedClass)
    );

    const unsubscribe = onSnapshot(gradesQuery, async (snapshot) => {
      const pupilIDs = [
        ...new Set(
          snapshot.docs.map((doc) => doc.data().pupilID).filter(Boolean)
        ),
      ];

      if (pupilIDs.length === 0) {
        if (!isCancelled) {
          setPupils([]);
          setSelectedPupil("");
        }
        return;
      }

      const profilesQuery = query(
        collection(db, "PupilsReg"),
        where("schoolId", "==", schoolId)
      );

      const profileSnapshot = await getDocs(profilesQuery);
      if (isCancelled) return;

      const profiles = profileSnapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      }));

      const historicalPupils = pupilIDs.map((pupilID) => {
        const profile = profiles.find((p) => p.studentID === pupilID);
        return (
          profile || {
            studentID: pupilID,
            studentName: `Pupil ${pupilID}`,
          }
        );
      });

      historicalPupils.sort((a, b) =>
        (a.studentName || "").localeCompare(b.studentName || "")
      );

      setPupils(historicalPupils);
      setSelectedPupil((prev) =>
        historicalPupils.some((p) => p.studentID === prev)
          ? prev
          : historicalPupils[0]?.studentID || ""
      );
    });

    return () => {
      isCancelled = true;
      unsubscribe();
    };
  }, [academicYear, selectedClass, schoolId]);

  // 5. Fetch ALL grades for the class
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
      setClassGradesData(snapshot.docs.map((doc) => doc.data()));
    });

    return () => unsubscribe();
  }, [academicYear, selectedClass, schoolId]);

  // 6. Fetch grades for selected pupil
  useEffect(() => {
    if (!academicYear || !selectedClass || !selectedPupil || !schoolId) {
      setPupilGradesData([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const q = query(
      collection(schooldb, "PupilGrades"),
      where("academicYear", "==", academicYear),
      where("schoolId", "==", schoolId),
      where("className", "==", selectedClass),
      where("pupilID", "==", selectedPupil)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      setPupilGradesData(snapshot.docs.map((doc) => doc.data()));
      setLoading(false);
    });

    return () => unsubscribe();
  }, [academicYear, selectedClass, selectedPupil, schoolId]);

  const pupilInfo = pupils.find((p) => p.studentID === selectedPupil);

  // 7. Compute All Three Terms, Subject Ranks, Annual Averages & Summaries
  const reportCardData = useMemo(() => {
    if (pupilGradesData.length === 0 || classGradesData.length === 0) {
      return {
        reportRows: [],
        termSummaries: { "Term 1": null, "Term 2": null, "Term 3": null },
        annualSummary: { avg: "0.0", rank: "—" },
        annualTotal: 0,
        subjectDivisor: 0,
      };
    }

    const normalizedClassGrades = classGradesData.map((d) => ({
      ...d,
      subject: (d.subject || "").trim(),
    }));
    const normalizedPupilGrades = pupilGradesData.map((d) => ({
      ...d,
      subject: (d.subject || "").trim(),
    }));

    const uniqueSubjects = [
      ...new Set(normalizedClassGrades.map((d) => d.subject).filter(Boolean)),
    ].sort();
    const pupilIDs = [
      ...new Set(normalizedClassGrades.map((d) => d.pupilID).filter(Boolean)),
    ];

    const parsedRegisteredCount = Number(classInfo?.numberOfSubjects);
    const requiredSubjects =
      Number.isFinite(parsedRegisteredCount) && parsedRegisteredCount > 0
        ? parsedRegisteredCount
        : null;
    const subjectDivisor = requiredSubjects || uniqueSubjects.length;

    const subjectTermRanks = calculateSubjectRanks(
      normalizedClassGrades,
      pupilIDs,
      uniqueSubjects
    );
    const subjectAnnualRanks = calculateSubjectAnnualRanks(
      normalizedClassGrades,
      pupilIDs,
      uniqueSubjects,
      calculationMode
    );

    const metrics = calculateOverallMetrics(
      normalizedClassGrades,
      pupilIDs,
      uniqueSubjects,
      selectedPupil,
      calculationMode,
      requiredSubjects
    );

    const reportRows = uniqueSubjects
      .map((subj) => {
        const t1Data = getTermScores(
          normalizedPupilGrades,
          selectedPupil,
          subj,
          "Term 1"
        );
        const t2Data = getTermScores(
          normalizedPupilGrades,
          selectedPupil,
          subj,
          "Term 2"
        );
        const t3Data = getTermScores(
          normalizedPupilGrades,
          selectedPupil,
          subj,
          "Term 3"
        );

        const t1Rank = subjectTermRanks[`${subj}_Term 1`]?.[selectedPupil] || "—";
        const t2Rank = subjectTermRanks[`${subj}_Term 2`]?.[selectedPupil] || "—";
        const t3Rank = subjectTermRanks[`${subj}_Term 3`]?.[selectedPupil] || "—";

        const subjectAnnualAverage = calculateAnnualMean(
          t1Data.rawMean,
          t2Data.rawMean,
          t3Data.rawMean,
          calculationMode
        );

        const annualRank = subjectAnnualRanks[subj]?.[selectedPupil] || "—";

        return {
          subject: subj,
          t1: {
            t1: t1Data.t1 !== null ? t1Data.t1 : "—",
            t2: t1Data.t2 !== null ? t1Data.t2 : "—",
            mean: t1Data.mean !== null ? t1Data.mean : "—",
            rank: t1Rank,
          },
          t2: {
            t1: t2Data.t1 !== null ? t2Data.t1 : "—",
            t2: t2Data.t2 !== null ? t2Data.t2 : "—",
            mean: t2Data.mean !== null ? t2Data.mean : "—",
            rank: t2Rank,
          },
          t3: {
            t1: t3Data.t1 !== null ? t3Data.t1 : "—",
            t2: t3Data.t2 !== null ? t3Data.t2 : "—",
            mean: t3Data.mean !== null ? t3Data.mean : "—",
            rank: t3Rank,
          },
          annualAverage:
            subjectAnnualAverage !== null
              ? Math.round(subjectAnnualAverage)
              : "—",
          annualRank,
        };
      })
      .filter(
        (row) =>
          row.t1.mean !== "—" || row.t2.mean !== "—" || row.t3.mean !== "—"
      );

    const annualTotal = reportRows.reduce(
      (sum, row) => sum + (Number(row.annualAverage) || 0),
      0
    );

    const rawAnnualSummary = metrics?.annualSummary || {};
    const computedAnnualAvg =
      subjectDivisor > 0
        ? (annualTotal / subjectDivisor).toFixed(1)
        : rawAnnualSummary.avg ?? "0.0";

    const normalizedTermSummaries = {
      "Term 1": metrics?.termSummaries?.["Term 1"] || null,
      "Term 2": metrics?.termSummaries?.["Term 2"] || null,
      "Term 3": metrics?.termSummaries?.["Term 3"] || null,
    };

    if (requiredSubjects) {
      ["Term 1", "Term 2", "Term 3"].forEach((termKey) => {
        const summary = normalizedTermSummaries[termKey];
        if (summary && typeof summary.total === "number") {
          normalizedTermSummaries[termKey] = {
            ...summary,
            percentage: (summary.total / requiredSubjects).toFixed(1),
          };
        }
      });
    }

    return {
      reportRows,
      termSummaries: normalizedTermSummaries,
      annualSummary: {
        avg: computedAnnualAvg,
        rank: rawAnnualSummary.rank ?? "—",
      },
      annualTotal,
      subjectDivisor,
    };
  }, [
    pupilGradesData,
    classGradesData,
    selectedPupil,
    calculationMode,
    classInfo,
  ]);

  const formatDOB = (dob) => {
    if (!dob) return "N/A";
    let date;
    if (dob?.toDate) {
      date = dob.toDate();
    } else if (dob instanceof Date) {
      date = dob;
    } else {
      date = new Date(dob);
    }
    if (isNaN(date.getTime())) return "N/A";
    return `${date.getDate()}/${date.getMonth() + 1}/${date.getFullYear()}`;
  };

  // 8. Generate Professional Three-Term PDF
  const handlePrintPDF = () => {
    if (!pupilInfo) return;

    const doc = new jsPDF({
      orientation: "landscape",
      unit: "pt",
      format: "A4",
    });
    const pupilPhotoUrl =
      pupilInfo.userPhotoUrl || "https://via.placeholder.com/96";
    const formattedDOB = formatDOB(pupilInfo.dob);
    const classPassingThreshold = getPassingThreshold(selectedClass);

    const loadImage = (url) =>
      new Promise((resolve) => {
        if (!url) return resolve(null);
        const img = new Image();
        img.src = url;
        img.crossOrigin = "anonymous";
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
      });

    Promise.all([loadImage(schoolLogoUrl), loadImage(pupilPhotoUrl)]).then(
      ([logo, pupilPhoto]) => {
        let y = 30;
        const pageWidth = doc.internal.pageSize.getWidth();
        const pageHeight = doc.internal.pageSize.getHeight();

        if (logo) {
          doc.saveGraphicsState();
          doc.setGState(new doc.GState({ opacity: 0.05 }));
          const watermarkWidth = 240;
          const watermarkHeight = 240;
          const watermarkX = (pageWidth - watermarkWidth) / 2;
          const watermarkY = (pageHeight - watermarkHeight) / 2 + 10;
          doc.addImage(
            logo,
            "PNG",
            watermarkX,
            watermarkY,
            watermarkWidth,
            watermarkHeight
          );
          doc.restoreGraphicsState();
        } else {
          doc.saveGraphicsState();
          doc.setGState(new doc.GState({ opacity: 0.04 }));
          doc.setFont("Helvetica", "bold");
          doc.setFontSize(45);
          doc.setTextColor(15, 23, 42);
          doc.text("OFFICIAL ACADEMIC RECORD", pageWidth / 2, pageHeight / 2 + 30, {
            align: "center",
            angle: 28,
          });
          doc.restoreGraphicsState();
        }

        doc.setFillColor(79, 70, 229);
        doc.rect(40, y - 5, pageWidth - 80, 4, "F");
        y += 15;

        doc.setFont("Helvetica", "bold");
        doc.setFontSize(18);
        doc.setTextColor(30, 41, 59);
        doc.text(schoolName || "Academic Center", pageWidth / 2, y, {
          align: "center",
        });
        y += 15;

        if (logo) doc.addImage(logo, "PNG", 45, y - 20, 55, 55);

        doc.setFont("Helvetica", "normal");
        doc.setFontSize(8.5);
        doc.setTextColor(100, 116, 139);

        const details = [
          schoolAddress || "Address not found",
          schoolMotto ? `"${schoolMotto}"` : null,
          schoolContact ? `Contact: ${schoolContact}` : null,
        ].filter(Boolean);

        details.forEach((line, index) => {
          doc.text(line, pageWidth / 2, y + index * 11, { align: "center" });
        });

        const rightX = pageWidth - 95;
        if (pupilPhoto) {
          doc.setFillColor(241, 245, 249);
          doc.rect(rightX - 2, y - 22, 59, 59, "F");
          doc.addImage(pupilPhoto, "JPEG", rightX, y - 20, 55, 55);
        }

        y += 40;

        doc.setDrawColor(226, 232, 240);
        doc.setLineWidth(1);
        doc.line(40, y, pageWidth - 40, y);
        y += 12;

        doc.setFillColor(248, 250, 252);
        doc.rect(40, y, pageWidth - 80, 58, "F");
        doc.setDrawColor(203, 213, 225);
        doc.setLineWidth(0.5);
        doc.rect(40, y, pageWidth - 80, 58, "S");

        doc.setFontSize(8.5);
        doc.setTextColor(100, 116, 139);
        doc.setFont("Helvetica", "bold");

        doc.text("PUPIL NAME:", 55, y + 16);
        doc.text("STUDENT ID:", 55, y + 30);
        doc.text("DATE OF BIRTH:", 55, y + 44);

        doc.setFont("Helvetica", "normal");
        doc.text(
          (pupilInfo.studentName || pupilInfo.studentID).toUpperCase(),
          130,
          y + 16
        );
        doc.text(pupilInfo.studentID, 130, y + 30);
        doc.text(formattedDOB, 130, y + 44);

        doc.setFont("Helvetica", "bold");
        doc.setTextColor(100, 116, 139);
        doc.text("CLASS / YEAR:", pageWidth / 2 - 30, y + 16);
        doc.text("REPORT CARD TYPE:", pageWidth / 2 - 30, y + 30);

        doc.setFont("Helvetica", "normal");
        doc.setTextColor(30, 41, 59);
        doc.text(
          `${selectedClass || "N/A"} (${totalPupilsInClass} pupils) | ${academicYear}`,
          pageWidth / 2 + 70,
          y + 16
        );
        doc.text(
          "Three-Term Complete Comprehensive Report Card",
          pageWidth / 2 + 70,
          y + 30
        );

        y += 55;

        const multiHeaders = [
          [
            {
              content: "Subject",
              rowSpan: 2,
              styles: { halign: "left", valign: "middle" },
            },
            { content: "Term 1", colSpan: 4, styles: { halign: "center" } },
            { content: "Term 2", colSpan: 4, styles: { halign: "center" } },
            { content: "Term 3", colSpan: 4, styles: { halign: "center" } },
            { content: "Annual Overall", colSpan: 3, styles: { halign: "center" } },
          ],
          [
            "T1",
            "T2",
            "Mean",
            "Rnk",
            "T1",
            "T2",
            "Mean",
            "Rnk",
            "T1",
            "T2",
            "Mean",
            "Rnk",
            "Avg",
            "Rnk",
            "Remark",
          ],
        ];

        const tableRows = reportCardData.reportRows.map((r) => [
          r.subject,
          r.t1.t1,
          r.t1.t2,
          r.t1.mean,
          r.t1.rank,
          r.t2.t1,
          r.t2.t2,
          r.t2.mean,
          r.t2.rank,
          r.t3.t1,
          r.t3.t2,
          r.t3.mean,
          r.t3.rank,
          r.annualAverage,
          r.annualRank,
          getRemark(r.annualAverage),
        ]);

        const summaryT1 = reportCardData.termSummaries["Term 1"];
        const summaryT2 = reportCardData.termSummaries["Term 2"];
        const summaryT3 = reportCardData.termSummaries["Term 3"];

        const totalsRow = [
          "TOTAL",
          "",
          "",
          summaryT1?.total ?? "—",
          "",
          "",
          "",
          summaryT2?.total ?? "—",
          "",
          "",
          "",
          summaryT3?.total ?? "—",
          "",
          "",
          "",
          "",
        ];

        const percentRow = [
          "PERCENTAGE",
          "",
          "",
          `${summaryT1?.percentage ?? "—"}%`,
          "",
          "",
          "",
          `${summaryT2?.percentage ?? "—"}%`,
          "",
          "",
          "",
          `${summaryT3?.percentage ?? "—"}%`,
          "",
          `${reportCardData.annualSummary.avg}%`,
          "",
          getRemark(reportCardData.annualSummary.avg),
        ];

        const rankRow = [
          "RANK",
          "",
          "",
          `${summaryT1?.rank ?? "—"} / ${totalPupilsInClass}`,
          "",
          "",
          "",
          `${summaryT2?.rank ?? "—"} / ${totalPupilsInClass}`,
          "",
          "",
          "",
          `${summaryT3?.rank ?? "—"} / ${totalPupilsInClass}`,
          "",
          "",
          `${reportCardData.annualSummary.rank} / ${totalPupilsInClass}`,
          "",
        ];

        tableRows.push(totalsRow, percentRow, rankRow);

        autoTable(doc, {
          startY: y,
          head: multiHeaders,
          body: tableRows,
          theme: "grid",
          styles: {
            halign: "center",
            fontSize: 7.5,
            font: "Helvetica",
            cellPadding: 3.5,
          },
          headStyles: {
            fillColor: [79, 70, 229],
            textColor: 255,
            fontStyle: "bold",
          },
          margin: { left: 40, right: 40 },
          columnStyles: { 0: { halign: "left", fontStyle: "bold", cellWidth: 120 } },
          didParseCell: (data) => {
            const totalRowsStartIndex = tableRows.length - 3;
            if (
              data.cell.section === "body" &&
              data.row.index >= totalRowsStartIndex
            ) {
              data.cell.styles.fillColor = [241, 245, 249];
              data.cell.styles.fontStyle = "bold";
              if (data.column.index === 0) {
                data.cell.styles.textColor = [79, 70, 229];
              }
            }

            if (
              data.cell.section === "body" &&
              data.row.index < totalRowsStartIndex &&
              data.column.index > 0
            ) {
              const index = data.column.index;
              const scoreIndexes = [1, 2, 3, 5, 6, 7, 9, 10, 11, 13];
              if (scoreIndexes.includes(index)) {
                const valStr = data.cell.text[0];
                if (valStr !== "—") {
                  const score = Number(valStr);
                  if (!isNaN(score)) {
                    data.cell.styles.textColor =
                      score >= classPassingThreshold
                        ? [37, 99, 235]
                        : [244, 63, 94];
                    data.cell.styles.fontStyle = "bold";
                  }
                }
              }
            }
          },
        });

        let currentY = doc.lastAutoTable.finalY + 12;

        const leftBoxHeight = 75;
        doc.setFillColor(248, 250, 252);
        doc.rect(40, currentY, pageWidth / 2 - 50, leftBoxHeight, "F");
        doc.rect(40, currentY, pageWidth / 2 - 50, leftBoxHeight, "S");

        doc.setTextColor(79, 70, 229);
        doc.setFont("Helvetica", "bold");
        doc.setFontSize(8);
        doc.text("ANNUAL PERFORMANCE METRICS", 50, currentY + 13);

        doc.setFont("Helvetica", "normal");
        doc.setTextColor(30, 41, 59);

        doc.text("Annual Overall Total:", 50, currentY + 28);
        doc.text("Annual Weighted Average:", 50, currentY + 43);
        doc.text("Final Position in Class:", 50, currentY + 58);
        doc.text("Promoted To / Repeat:", 50, currentY + 73);

        doc.setFont("Helvetica", "bold");
        doc.setTextColor(79, 70, 229);

        doc.text(
          `${reportCardData.annualTotal}`,
          pageWidth / 2 - 55,
          currentY + 28,
          { align: "right" }
        );
        doc.text(
          `${reportCardData.annualSummary.avg}%`,
          pageWidth / 2 - 55,
          currentY + 43,
          { align: "right" }
        );
        doc.text(
          `${reportCardData.annualSummary.rank} / ${totalPupilsInClass}`,
          pageWidth / 2 - 55,
          currentY + 58,
          { align: "right" }
        );

        doc.setTextColor(30, 41, 59);
        doc.setFont("Helvetica", "normal");
        doc.text(
          ".........................................................",
          165,
          currentY + 73
        );

        const rightBoxX = pageWidth / 2 + 10;
        const boxWidth = pageWidth / 2 - 50;
        const boxHeight = 72;

        doc.setFillColor(248, 250, 252);
        doc.rect(rightBoxX, currentY, boxWidth, boxHeight, "F");
        doc.rect(rightBoxX, currentY, boxWidth, boxHeight, "S");

        doc.setFont("Helvetica", "bold");
        doc.setFontSize(8);
        doc.setTextColor(79, 70, 229);
        doc.text(
          "INSTITUTIONAL ATTENDANCE TRACKER",
          rightBoxX + 12,
          currentY + 13
        );

        doc.setFont("Helvetica", "bold");
        doc.setFontSize(7.5);
        doc.setTextColor(30, 41, 59);

        doc.text("Term 1", rightBoxX + 120, currentY + 28);
        doc.text("Term 2", rightBoxX + 190, currentY + 28);
        doc.text("Term 3", rightBoxX + 260, currentY + 28);

        doc.setFont("Helvetica", "normal");
        doc.text("Days Present", rightBoxX + 15, currentY + 43);
        doc.text("______", rightBoxX + 120, currentY + 43);
        doc.text("______", rightBoxX + 190, currentY + 43);
        doc.text("______", rightBoxX + 260, currentY + 43);

        doc.text("Days Absent", rightBoxX + 15, currentY + 57);
        doc.text("______", rightBoxX + 120, currentY + 57);
        doc.text("______", rightBoxX + 190, currentY + 57);
        doc.text("______", rightBoxX + 260, currentY + 57);

        doc.text("Days Late", rightBoxX + 15, currentY + 71);
        doc.text("______", rightBoxX + 120, currentY + 71);
        doc.text("______", rightBoxX + 190, currentY + 71);
        doc.text("______", rightBoxX + 260, currentY + 71);

        currentY += 92;

        doc.setFont("Helvetica", "bold");
        doc.setFontSize(8);
        doc.setTextColor(79, 70, 229);
        doc.text("PRINCIPAL'S COMMENTS:", 40, currentY);

        doc.setDrawColor(80);
        doc.line(160, currentY + 1, pageWidth - 40, currentY + 1);
        currentY += 15;

        doc.setFont("Helvetica", "normal");
        doc.setFontSize(7);
        doc.setTextColor(148, 163, 184);
        doc.text(
          "GRADING SCALE:  [Excellent: 80-100]   [Very Good: 70-79]   [Credit: 50-69]   [Pass: 40-49]   [Fail: Under 40]",
          40,
          currentY
        );
        currentY += 28;

        doc.setFont("Helvetica", "normal");
        doc.setFontSize(8);
        doc.setTextColor(100, 116, 139);

        doc.line(40, currentY, 180, currentY);
        doc.text("Class Teacher's Signature & Date", 40, currentY + 12);

        doc.line(pageWidth / 2 - 70, currentY, pageWidth / 2 + 70, currentY);
        doc.text("Principal's Signature & Date", pageWidth / 2 - 70, currentY + 12);

        doc.line(pageWidth - 220, currentY, pageWidth - 80, currentY);
        doc.text("Official School Stamp", pageWidth - 220, currentY + 12);

        doc.save(
          `${pupilInfo.studentName || pupilInfo.studentID}_Comprehensive_Annual_Report.pdf`
        );
      }
    );
  };

  return (
    <div className="max-w-7xl mx-auto p-4 md:p-8 bg-slate-50 min-h-screen">
      {/* Settings Panel */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6 mb-6">
        <h2 className="text-xl font-bold text-slate-800 mb-4 flex items-center gap-2">
          <span className="h-6 w-1.5 bg-indigo-600 rounded-full inline-block"></span>
          Annual Multi-Term Report Card System ({schoolName || "Administrative Center"})
        </h2>

        {/* Dropdowns */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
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
                <option key={y} value={y}>
                  {y}
                </option>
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
                <option key={c} value={c}>
                  {c}
                </option>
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

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
              Annual Calculation
            </label>
            <select
              className="w-full border border-slate-200 rounded-lg px-3 py-2 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              value={calculationMode}
              onChange={(e) => setCalculationMode(e.target.value)}
            >
              <option value="auto">Auto (Available Terms)</option>
              <option value="term1_2">Term 1 + Term 2</option>
              <option value="term2_3">Term 2 + Term 3</option>
              <option value="3">Divide by 3 Terms</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 mt-6 border-t border-slate-100 pt-4">
          <p className="text-xs text-slate-500">
            Percentage Divisor:{" "}
            <span className="font-semibold text-indigo-700">
              {classInfo?.numberOfSubjects
                ? `${classInfo.numberOfSubjects} Subjects (ClassRegistration)`
                : `${reportCardData.subjectDivisor} Subjects (Fallback)`}
            </span>{" "}
            • Pass Threshold:{" "}
            <span className="font-semibold text-slate-700">
              {getPassingThreshold(selectedClass)}
            </span>
          </p>
          <button
            onClick={handlePrintPDF}
            className="bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-2 rounded-xl text-sm font-semibold shadow-sm transition-colors disabled:bg-slate-300"
            disabled={loading || reportCardData.reportRows.length === 0}
          >
            Export Comprehensive PDF
          </button>
        </div>
      </div>

      {/* Report Card Screen Layout */}
      {pupilInfo && (
        <div className="bg-white rounded-2xl shadow-md border border-slate-200/80 p-6 md:p-8 relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-2 bg-gradient-to-r from-indigo-500 via-purple-500 to-indigo-600"></div>

          {/* School Banner */}
          <div className="flex flex-col md:flex-row justify-between items-center md:items-start border-b border-slate-100 pb-6 mb-6 gap-6">
            <div className="flex items-center gap-4">
              {schoolLogoUrl ? (
                <img
                  src={schoolLogoUrl}
                  alt="Logo"
                  className="w-16 h-16 object-contain"
                />
              ) : (
                <div className="w-16 h-16 bg-slate-100 rounded-xl flex items-center justify-center text-slate-400 text-xs">
                  No Logo
                </div>
              )}
              <div>
                <h3 className="text-xl font-bold text-slate-800">
                  {schoolName || "Unknown Institution"}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {schoolAddress || "Academic Address"}
                </p>
                {schoolMotto && (
                  <p className="text-[11px] italic text-slate-400 mt-1">
                    "{schoolMotto}"
                  </p>
                )}
                {schoolContact && (
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    {schoolContact}
                    {email ? ` • ${email}` : ""}
                  </p>
                )}
              </div>
            </div>

            {/* Profile Frame */}
            <div className="flex items-center gap-4 bg-slate-50 p-3 rounded-xl border border-slate-100">
              {pupilInfo.userPhotoUrl ? (
                <img
                  src={pupilInfo.userPhotoUrl}
                  alt="Pupil Portrait"
                  className="w-14 h-14 object-cover rounded-lg border border-slate-200"
                />
              ) : (
                <div className="w-14 h-14 bg-slate-200 rounded-lg flex items-center justify-center text-slate-500 font-bold text-[10px]">
                  Photo
                </div>
              )}
              <div>
                <p className="text-[10px] uppercase tracking-wider font-semibold text-slate-400">
                  Cardholder
                </p>
                <p className="text-sm font-bold text-slate-800">
                  {pupilInfo.studentName}
                </p>
                <p className="text-xs text-slate-500">ID: {pupilInfo.studentID}</p>
              </div>
            </div>
          </div>

          {/* Academic Profiles Info Block */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 bg-slate-50/50 p-4 rounded-xl border border-slate-100 mb-6 text-xs">
            <div>
              <span className="block text-[10px] font-bold text-slate-400 uppercase">
                Class Stream
              </span>
              <span className="font-semibold text-slate-700">
                {selectedClass || "N/A"}
              </span>
            </div>
            <div>
              <span className="block text-[10px] font-bold text-slate-400 uppercase">
                Demographics
              </span>
              <span className="font-semibold text-slate-700">
                {totalPupilsInClass} Pupils
              </span>
            </div>
            <div>
              <span className="block text-[10px] font-bold text-slate-400 uppercase">
                Calendar Block
              </span>
              <span className="font-semibold text-slate-700">{academicYear}</span>
            </div>
            <div>
              <span className="block text-[10px] font-bold text-slate-400 uppercase">
                Record Status
              </span>
              <span className="font-semibold text-indigo-600">
                Full Academic Year
              </span>
            </div>
          </div>

          {/* Matrix Grid */}
          {loading ? (
            <div className="text-center text-indigo-600 font-medium py-12">
              Fetching cumulative year records...
            </div>
          ) : reportCardData.reportRows.length > 0 ? (
            <div>
              <div className="overflow-x-auto border border-slate-200 rounded-xl mb-6 shadow-sm">
                <table className="min-w-full text-xs text-center border-collapse">
                  <thead className="bg-indigo-900 text-white divide-y divide-indigo-800">
                    <tr>
                      <th
                        rowSpan="2"
                        className="px-4 py-3 text-left font-semibold tracking-wider border-r border-indigo-800"
                      >
                        Subject Detail
                      </th>
                      <th
                        colSpan="4"
                        className="py-2 border-r border-indigo-800 tracking-wider"
                      >
                        Term 1
                      </th>
                      <th
                        colSpan="4"
                        className="py-2 border-r border-indigo-800 tracking-wider"
                      >
                        Term 2
                      </th>
                      <th
                        colSpan="4"
                        className="py-2 border-r border-indigo-800 tracking-wider"
                      >
                        Term 3
                      </th>
                      <th colSpan="3" className="py-2 bg-indigo-950 tracking-wider">
                        Annual Overall
                      </th>
                    </tr>
                    <tr>
                      <th className="py-2 bg-indigo-800/40 w-12 border-r border-indigo-800">
                        T1
                      </th>
                      <th className="py-2 bg-indigo-800/40 w-12 border-r border-indigo-800">
                        T2
                      </th>
                      <th className="py-2 bg-indigo-800/60 w-14 border-r border-indigo-800 font-bold">
                        Mean
                      </th>
                      <th className="py-2 bg-indigo-800/30 w-12 border-r border-indigo-800 italic">
                        Rnk
                      </th>

                      <th className="py-2 bg-indigo-800/40 w-12 border-r border-indigo-800">
                        T1
                      </th>
                      <th className="py-2 bg-indigo-800/40 w-12 border-r border-indigo-800">
                        T2
                      </th>
                      <th className="py-2 bg-indigo-800/60 w-14 border-r border-indigo-800 font-bold">
                        Mean
                      </th>
                      <th className="py-2 bg-indigo-800/30 w-12 border-r border-indigo-800 italic">
                        Rnk
                      </th>

                      <th className="py-2 bg-indigo-800/40 w-12 border-r border-indigo-800">
                        T1
                      </th>
                      <th className="py-2 bg-indigo-800/40 w-12 border-r border-indigo-800">
                        T2
                      </th>
                      <th className="py-2 bg-indigo-800/60 w-14 border-r border-indigo-800 font-bold">
                        Mean
                      </th>
                      <th className="py-2 bg-indigo-800/30 w-12 border-r border-indigo-800 italic">
                        Rnk
                      </th>

                      <th className="py-2 bg-indigo-950 w-16 border-r border-indigo-950 font-bold">
                        Avg
                      </th>
                      <th className="py-2 bg-indigo-950/80 w-12 border-r border-indigo-950/60 italic">
                        Rnk
                      </th>
                      <th className="py-2 bg-indigo-950/70 w-24 font-bold italic">
                        Remarks
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {reportCardData.reportRows.map((row, idx) => (
                      <tr key={idx} className="hover:bg-slate-50/50 transition">
                        <td className="text-left px-4 py-3 font-bold text-slate-700 border-r border-slate-200 bg-slate-50/30">
                          {row.subject}
                        </td>

                        {/* Term 1 */}
                        <td
                          className={`py-3 border-r border-slate-200 ${getGradeColor(
                            row.t1.t1,
                            selectedClass
                          )}`}
                        >
                          {row.t1.t1}
                        </td>
                        <td
                          className={`py-3 border-r border-slate-200 ${getGradeColor(
                            row.t1.t2,
                            selectedClass
                          )}`}
                        >
                          {row.t1.t2}
                        </td>
                        <td
                          className={`py-3 font-semibold border-r border-slate-200 bg-slate-50/40 ${getGradeColor(
                            row.t1.mean,
                            selectedClass
                          )}`}
                        >
                          {row.t1.mean}
                        </td>
                        <td className="py-3 border-r border-slate-200 text-slate-500 font-medium">
                          {row.t1.rank}
                        </td>

                        {/* Term 2 */}
                        <td
                          className={`py-3 border-r border-slate-200 ${getGradeColor(
                            row.t2.t1,
                            selectedClass
                          )}`}
                        >
                          {row.t2.t1}
                        </td>
                        <td
                          className={`py-3 border-r border-slate-200 ${getGradeColor(
                            row.t2.t2,
                            selectedClass
                          )}`}
                        >
                          {row.t2.t2}
                        </td>
                        <td
                          className={`py-3 font-semibold border-r border-slate-200 bg-slate-50/40 ${getGradeColor(
                            row.t2.mean,
                            selectedClass
                          )}`}
                        >
                          {row.t2.mean}
                        </td>
                        <td className="py-3 border-r border-slate-200 text-slate-500 font-medium">
                          {row.t2.rank}
                        </td>

                        {/* Term 3 */}
                        <td
                          className={`py-3 border-r border-slate-200 ${getGradeColor(
                            row.t3.t1,
                            selectedClass
                          )}`}
                        >
                          {row.t3.t1}
                        </td>
                        <td
                          className={`py-3 border-r border-slate-200 ${getGradeColor(
                            row.t3.t2,
                            selectedClass
                          )}`}
                        >
                          {row.t3.t2}
                        </td>
                        <td
                          className={`py-3 font-semibold border-r border-slate-200 bg-slate-50/40 ${getGradeColor(
                            row.t3.mean,
                            selectedClass
                          )}`}
                        >
                          {row.t3.mean}
                        </td>
                        <td className="py-3 border-r border-slate-200 text-slate-500 font-medium">
                          {row.t3.rank}
                        </td>

                        {/* Annual Summary */}
                        <td
                          className={`py-3 font-bold border-r border-slate-200 bg-indigo-50/30 ${getGradeColor(
                            row.annualAverage,
                            selectedClass
                          )}`}
                        >
                          {row.annualAverage}
                        </td>
                        <td className="py-3 font-bold text-indigo-700 bg-indigo-50/20 border-r border-slate-200">
                          {row.annualRank}
                        </td>
                        <td className="py-3 font-semibold bg-indigo-50/10 text-slate-700">
                          {getRemark(row.annualAverage)}
                        </td>
                      </tr>
                    ))}

                    {/* Total Row */}
                    <tr className="bg-slate-50 font-bold border-t-2 border-slate-300">
                      <td className="text-left px-4 py-2.5 text-indigo-700 border-r border-slate-200">
                        TOTAL
                      </td>
                      <td colSpan="2" className="border-r border-slate-200"></td>
                      <td className="py-2.5 border-r border-slate-200 text-slate-800">
                        {reportCardData.termSummaries["Term 1"]?.total ?? "—"}
                      </td>
                      <td className="border-r border-slate-200"></td>
                      <td colSpan="2" className="border-r border-slate-200"></td>
                      <td className="py-2.5 border-r border-slate-200 text-slate-800">
                        {reportCardData.termSummaries["Term 2"]?.total ?? "—"}
                      </td>
                      <td className="border-r border-slate-200"></td>
                      <td colSpan="2" className="border-r border-slate-200"></td>
                      <td className="py-2.5 border-r border-slate-200 text-slate-800">
                        {reportCardData.termSummaries["Term 3"]?.total ?? "—"}
                      </td>
                      <td className="border-r border-slate-200"></td>
                      <td className="py-2.5 border-r border-slate-200 font-bold text-indigo-800 bg-indigo-50/50">
                        {reportCardData.annualTotal}
                      </td>
                      <td className="border-r border-slate-200"></td>
                      <td></td>
                    </tr>

                    {/* Percentage Row */}
                    <tr className="bg-slate-50 font-bold">
                      <td className="text-left px-4 py-2.5 text-indigo-700 border-r border-slate-200">
                        PERCENTAGE
                      </td>
                      <td colSpan="2" className="border-r border-slate-200"></td>
                      <td className="py-2.5 border-r border-slate-200 text-indigo-700">
                        {reportCardData.termSummaries["Term 1"]?.percentage ?? "—"}%
                      </td>
                      <td className="border-r border-slate-200"></td>
                      <td colSpan="2" className="border-r border-slate-200"></td>
                      <td className="py-2.5 border-r border-slate-200 text-indigo-700">
                        {reportCardData.termSummaries["Term 2"]?.percentage ?? "—"}%
                      </td>
                      <td className="border-r border-slate-200"></td>
                      <td colSpan="2" className="border-r border-slate-200"></td>
                      <td className="py-2.5 border-r border-slate-200 text-indigo-700">
                        {reportCardData.termSummaries["Term 3"]?.percentage ?? "—"}%
                      </td>
                      <td className="border-r border-slate-200"></td>
                      <td className="py-2.5 border-r border-slate-200 text-indigo-800 bg-indigo-50/50">
                        {reportCardData.annualSummary.avg}%
                      </td>
                      <td className="border-r border-slate-200"></td>
                      <td></td>
                    </tr>

                    {/* Rank Row */}
                    <tr className="bg-slate-50 font-bold">
                      <td className="text-left px-4 py-2.5 text-indigo-700 border-r border-slate-200">
                        RANK
                      </td>
                      <td colSpan="2" className="border-r border-slate-200"></td>
                      <td className="py-2.5 border-r border-slate-200 text-indigo-700">
                        {reportCardData.termSummaries["Term 1"]?.rank ?? "—"} /{" "}
                        {totalPupilsInClass}
                      </td>
                      <td className="border-r border-slate-200"></td>
                      <td colSpan="2" className="border-r border-slate-200"></td>
                      <td className="py-2.5 border-r border-slate-200 text-indigo-700">
                        {reportCardData.termSummaries["Term 2"]?.rank ?? "—"} /{" "}
                        {totalPupilsInClass}
                      </td>
                      <td className="border-r border-slate-200"></td>
                      <td colSpan="2" className="border-r border-slate-200"></td>
                      <td className="py-2.5 border-r border-slate-200 text-indigo-700">
                        {reportCardData.termSummaries["Term 3"]?.rank ?? "—"} /{" "}
                        {totalPupilsInClass}
                      </td>
                      <td className="border-r border-slate-200"></td>
                      <td className="border-r border-slate-200"></td>
                      <td className="py-2.5 border-r border-slate-200 text-indigo-700 bg-indigo-50/50">
                        {reportCardData.annualSummary.rank} / {totalPupilsInClass}
                      </td>
                      <td></td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Attendance & Analytics Footer Panel */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-8">
                <div className="bg-indigo-50/50 border border-indigo-100 rounded-xl p-5">
                  <h4 className="text-xs font-bold text-indigo-700 tracking-wider uppercase mb-3">
                    Year-End Analytics Summary
                  </h4>
                  <div className="space-y-2.5">
                    <div className="flex justify-between items-center text-sm border-b border-indigo-100 pb-2">
                      <span className="text-slate-600">
                        Weighted Year-End Average:
                      </span>
                      <span className="font-extrabold text-indigo-900 text-base">
                        {reportCardData.annualSummary.avg}%
                      </span>
                    </div>
                    <div className="flex justify-between items-center text-sm">
                      <span className="text-slate-600">
                        Final Cumulative Positioning:
                      </span>
                      <span className="font-extrabold text-indigo-700 text-base">
                        {reportCardData.annualSummary.rank}{" "}
                        <span className="text-xs font-medium text-slate-400">
                          / {totalPupilsInClass}
                        </span>
                      </span>
                    </div>
                  </div>
                </div>

                <div className="bg-slate-50 border border-slate-200 rounded-xl p-5">
                  <h4 className="text-xs font-bold text-slate-500 tracking-wider uppercase mb-3">
                    Institutional Attendance Tracker
                  </h4>
                  <div className="grid grid-cols-3 gap-4 text-center">
                    <div className="bg-white p-3 rounded-lg border border-slate-100 shadow-sm">
                      <span className="block text-[10px] font-bold text-slate-400 uppercase mb-1">
                        Present
                      </span>
                      <span className="text-xs font-mono font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded">
                        [Manual]
                      </span>
                    </div>
                    <div className="bg-white p-3 rounded-lg border border-slate-100 shadow-sm">
                      <span className="block text-[10px] font-bold text-slate-400 uppercase mb-1">
                        Absent
                      </span>
                      <span className="text-xs font-mono font-bold text-rose-600 bg-rose-50 px-2 py-0.5 rounded">
                        [Manual]
                      </span>
                    </div>
                    <div className="bg-white p-3 rounded-lg border border-slate-100 shadow-sm">
                      <span className="block text-[10px] font-bold text-slate-400 uppercase mb-1">
                        Late
                      </span>
                      <span className="text-xs font-mono font-bold text-amber-600 bg-amber-50 px-2 py-0.5 rounded">
                        [Manual]
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="text-center py-12 text-slate-400 border border-dashed border-slate-200 rounded-xl text-xs">
              No cumulative grade database records resolved under this pupil profile.
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default GeneralReportCard;