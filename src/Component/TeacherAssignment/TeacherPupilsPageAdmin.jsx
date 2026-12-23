import React, { useState, useEffect, useMemo } from "react";
import { db } from "../../../firebase";
import { schooldb } from "../Database/SchoolsResults";
import { pupilLoginFetch } from "../Database/PupilLogin";
import {
  collection,
  onSnapshot,
  query,
  where,
  setDoc,
  addDoc,
  doc,
  serverTimestamp,
  getDocs,
  deleteDoc,
} from "firebase/firestore";
import { useLocation } from "react-router-dom";
import { useAuth } from "../Security/AuthContext";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import localforage from "localforage";

const gradesStore = localforage.createInstance({
  name: "GradesAudit",
  storeName: "pupilGrades",
});

const TESTS = [
  "Term 1 T1",
  "Term 1 T2",
  "Term 2 T1",
  "Term 2 T2",
  "Term 3 T1",
  "Term 3 T2",
];

const normalize = (val = "") => val.trim();

const getLoggedInActor = (contextUser, stateFallback) => {
  let saved = null;
  try {
    saved = JSON.parse(localStorage.getItem("schoolUser") || "null");
  } catch {
    saved = null;
  }

  const session = contextUser?.data ? contextUser : saved;
  const d = session?.data || {};
  const role = session?.role || stateFallback?.role || "admin";

  const name =
    normalize(
      d.adminName ||
        d.teacherName ||
        d.ceoName ||
        d.className ||
        d.studentName ||
        session?.userName ||
        stateFallback?.adminName ||
        stateFallback?.userName
    ) || "Admin Override";

  const id =
    normalize(
      d.adminID ||
        d.teacherID ||
        d.ceoID ||
        d.classId ||
        d.studentID ||
        session?.userID
    ) || "unknown";

  return { name, id, role };
};

const GradesAuditPage = () => {
  const location = useLocation();
  const { user } = useAuth();
  const schoolId = location.state?.schoolId || user?.schoolId || "N/A";

  const actor = useMemo(
    () => getLoggedInActor(user, location.state),
    [user, location.state]
  );

  const [allTeachers, setAllTeachers] = useState([]);
  const [selectedTeacherName, setSelectedTeacherName] = useState("");
  const [currentGrades, setCurrentGrades] = useState({}); // { pupilID: { grade, teacher, docId, lastModifiedByAdminName, lastModifiedByAdminID } }
  const [updatedGrades, setUpdatedGrades] = useState({}); // Pending updates for current scope
  const [assignments, setAssignments] = useState([]);
  const [pupils, setPupils] = useState([]);
  const [selectedClass, setSelectedClass] = useState("");
  const [selectedSubject, setSelectedSubject] = useState("");
  const [selectedTest, setSelectedTest] = useState("Term 1 T1");

  const [academicYearOptions, setAcademicYearOptions] = useState([]);
  const [academicYear, setAcademicYear] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const cleanClass = normalize(selectedClass);
  const cleanSubject = normalize(selectedSubject);
  const cleanTest = normalize(selectedTest);
  const cleanYear = normalize(academicYear);

  const pendingKey =
    schoolId && cleanClass && cleanSubject && cleanTest && cleanYear
      ? `pending_${schoolId}_${cleanClass}_${cleanSubject}_${cleanTest}_${cleanYear}`
      : null;

  // --- 1. Fetch Teachers & Assignments ---
  useEffect(() => {
    if (!schoolId || schoolId === "N/A") return;
    const qAssignments = query(
      collection(db, "TeacherAssignments"),
      where("schoolId", "==", schoolId)
    );

    const unsub = onSnapshot(qAssignments, (snapshot) => {
      const data = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
      const uniqueTeachers = [...new Set(data.map((a) => a.teacher).filter(Boolean))].sort();
      setAllTeachers(uniqueTeachers);

      const uniqueAssignments = data
        .reduce((acc, assignment) => {
          const className = normalize(assignment.className);
          if (!className) return acc;
          const subs = (assignment.subjects || []).map(normalize).filter(Boolean);
          const existing = acc.find((a) => a.className === className);
          if (existing) {
            subs.forEach((s) => {
              if (!existing.subjects.includes(s)) existing.subjects.push(s);
            });
          } else {
            acc.push({ ...assignment, className, subjects: [...new Set(subs)] });
          }
          return acc;
        }, [])
        .sort((a, b) => a.className.localeCompare(b.className));

      setAssignments(uniqueAssignments);

      if (uniqueAssignments.length > 0) {
        setSelectedClass((prev) =>
          prev && uniqueAssignments.some((a) => a.className === prev)
            ? prev
            : uniqueAssignments[0].className
        );
        setSelectedSubject((prev) => {
          const current = uniqueAssignments.find((a) => a.className === selectedClass);
          const pool = current?.subjects || uniqueAssignments[0].subjects;
          return prev && pool.includes(prev) ? prev : pool[0] || "";
        });
      }
    });

    return () => unsub();
  }, [schoolId, selectedClass]);

  // --- 2. Fetch Academic Years for this school ---
  useEffect(() => {
    if (!schoolId || schoolId === "N/A") return;

    const q = query(
      collection(pupilLoginFetch, "PupilsReg"),
      where("schoolId", "==", schoolId)
    );

    const unsub = onSnapshot(q, (snapshot) => {
      if (!snapshot.empty) {
        const years = snapshot.docs
          .map((d) => normalize(d.data().academicYear))
          .filter(Boolean);
        const sortedUniqueYears = [...new Set(years)].sort().reverse();
        setAcademicYearOptions(sortedUniqueYears);
        if (sortedUniqueYears.length > 0) {
          setAcademicYear((prev) =>
            sortedUniqueYears.includes(prev) ? prev : sortedUniqueYears[0]
          );
        }
      } else {
        setAcademicYearOptions([]);
        setAcademicYear("");
      }
    });

    return () => unsub();
  }, [schoolId]);

  // --- 3. Fetch pupils for selected class ---
  useEffect(() => {
    if (!cleanClass || !cleanYear || !schoolId || schoolId === "N/A") {
      setPupils([]);
      return;
    }

    const pupilsQuery = query(
      collection(pupilLoginFetch, "PupilsReg"),
      where("class", "==", cleanClass),
      where("academicYear", "==", cleanYear),
      where("schoolId", "==", schoolId)
    );

    const unsub = onSnapshot(pupilsQuery, (snapshot) => {
      const data = snapshot.docs
        .map((d) => {
          const raw = d.data();
          return {
            id: d.id,
            ...raw,
            studentID: raw.studentID || d.id,
          };
        })
        .sort((a, b) => (a.studentName || "").localeCompare(b.studentName || ""));

      setPupils(data);
    });

    return () => unsub();
  }, [cleanClass, cleanYear, schoolId]);

  // --- 4. Live grades subscription with deduplication & scoped cache ---
  useEffect(() => {
    if (
      !cleanClass ||
      !cleanSubject ||
      !cleanTest ||
      !cleanYear ||
      !schoolId ||
      schoolId === "N/A"
    ) {
      setCurrentGrades({});
      setUpdatedGrades({});
      return;
    }

    const cacheKey = `${schoolId}_${cleanClass}_${cleanSubject}_${cleanTest}_${cleanYear}`;
    let active = true;

    gradesStore.removeItem(cacheKey).catch(() => {});

    const baseConstraints = [
      where("className", "==", cleanClass),
      where("subject", "==", cleanSubject),
      where("test", "==", cleanTest),
      where("academicYear", "==", cleanYear),
      where("schoolId", "==", schoolId),
    ];

    const gradeQuery = selectedTeacherName
      ? query(
          collection(schooldb, "PupilGrades"),
          ...baseConstraints,
          where("teacher", "==", selectedTeacherName)
        )
      : query(collection(schooldb, "PupilGrades"), ...baseConstraints);

    const toMillis = (ts) => {
      if (!ts) return 0;
      if (typeof ts.toMillis === "function") return ts.toMillis();
      if (typeof ts.seconds === "number") return ts.seconds * 1000;
      return 0;
    };

    const unsubscribe = onSnapshot(
      gradeQuery,
      async (snapshot) => {
        if (!active) return;

        const gradesMap = {};
        const latestTimeByPupil = {};

        snapshot.docs.forEach((d) => {
          const data = d.data();
          const pid = data.pupilID;
          if (!pid) return;

          const docTime = Math.max(
            toMillis(data.lastModifiedByAdmin),
            toMillis(data.timestamp)
          );

          if (!(pid in latestTimeByPupil) || docTime >= latestTimeByPupil[pid]) {
            latestTimeByPupil[pid] = docTime;
            gradesMap[pid] = {
              grade: data.grade,
              teacher: data.teacher,
              lastModifiedByAdminName: data.lastModifiedByAdminName || "",
              lastModifiedByAdminID: data.lastModifiedByAdminID || "",
              docId: d.id,
            };
          }
        });

        setCurrentGrades(gradesMap);

        try {
          await gradesStore.setItem(cacheKey, gradesMap);
          if (pendingKey) {
            const pending = await gradesStore.getItem(pendingKey);
            if (active) {
              setUpdatedGrades(pending && typeof pending === "object" ? pending : {});
            }
          }
        } catch (err) {
          console.error("Cache sync error:", err);
        }
      },
      (err) => {
        console.error("Error listening to grades:", err);
      }
    );

    return () => {
      active = false;
      unsubscribe();
    };
  }, [cleanClass, cleanSubject, cleanTest, cleanYear, schoolId, selectedTeacherName, pendingKey]);

  // --- 5. Handle grade change with scoped local cache ---
  const handleGradeChange = (pupilID, value) => {
    const numValue = parseFloat(value);
    if (value !== "" && (isNaN(numValue) || numValue < 0)) return;

    setUpdatedGrades((prev) => {
      const next = { ...prev, [pupilID]: value === "" ? null : numValue };
      if (pendingKey) {
        gradesStore.setItem(pendingKey, next).catch((err) => console.error(err));
      }
      return next;
    });
  };

  const getDisplayGrade = (pupilID) => {
    if (Object.prototype.hasOwnProperty.call(updatedGrades, pupilID)) {
      return updatedGrades[pupilID] === null ? "" : updatedGrades[pupilID];
    }
    const g = currentGrades[pupilID]?.grade;
    return g === undefined || g === null ? "" : g;
  };

  // Helper to append an immutable audit trail entry
  const writeAuditLog = async ({ action, pupilID, oldGrade, newGrade, targetDocId }) => {
    try {
      await addDoc(collection(schooldb, "GradeAuditLogs"), {
        schoolId,
        academicYear: cleanYear,
        className: cleanClass,
        subject: cleanSubject,
        test: cleanTest,
        pupilID,
        targetDocId: targetDocId || null,
        action, // "ADD" | "UPDATE" | "DELETE"
        oldGrade: oldGrade ?? null,
        newGrade: newGrade ?? null,
        changedByName: actor.name,
        changedByID: actor.id,
        changedByRole: actor.role,
        changedAt: serverTimestamp(),
      });
    } catch (err) {
      console.error("Failed to write GradeAuditLogs entry:", err);
    }
  };

  // --- 6. Admin action (update/add/delete + audit log) ---
  const handleAdminAction = async (pupilID) => {
    if (!pendingKey) return;
    setSubmitting(true);
    const gradeData = currentGrades[pupilID];
    const newGradeValue = updatedGrades[pupilID];

    try {
      const existingSnap = await getDocs(
        query(
          collection(schooldb, "PupilGrades"),
          where("schoolId", "==", schoolId),
          where("pupilID", "==", pupilID),
          where("className", "==", cleanClass),
          where("subject", "==", cleanSubject),
          where("test", "==", cleanTest),
          where("academicYear", "==", cleanYear)
        )
      );

      if (newGradeValue === null) {
        if (!gradeData && existingSnap.empty) {
          alert("No grade to delete.");
          return;
        }
        if (!window.confirm(`Delete grade for ${pupilID}?`)) return;

        const oldGrade = existingSnap.docs[0]?.data()?.grade ?? gradeData?.grade ?? null;
        const targetDocId = existingSnap.docs[0]?.id || gradeData?.docId || null;

        await Promise.all(
          existingSnap.docs.map((d) => deleteDoc(doc(schooldb, "PupilGrades", d.id)))
        );
        await writeAuditLog({
          action: "DELETE",
          pupilID,
          oldGrade,
          newGrade: null,
          targetDocId,
        });
        alert(`Grade for ${pupilID} deleted by ${actor.name}`);
      } else if (typeof newGradeValue === "number" && !isNaN(newGradeValue)) {
        const existingDoc = existingSnap.docs[0];
        const targetDocId = existingDoc?.id || gradeData?.docId;
        const oldGrade = existingDoc?.data()?.grade ?? gradeData?.grade ?? null;

        if (targetDocId) {
          if (!window.confirm(`Update grade for ${pupilID}?`)) return;
          await setDoc(
            doc(schooldb, "PupilGrades", targetDocId),
            {
              className: cleanClass,
              subject: cleanSubject,
              test: cleanTest,
              academicYear: cleanYear,
              grade: newGradeValue,
              teacher: actor.name,
              lastModifiedByAdminName: actor.name,
              lastModifiedByAdminID: actor.id,
              lastModifiedByRole: actor.role,
              lastModifiedByAdmin: serverTimestamp(),
            },
            { merge: true }
          );
          await writeAuditLog({
            action: "UPDATE",
            pupilID,
            oldGrade,
            newGrade: newGradeValue,
            targetDocId,
          });
          alert(`Grade for ${pupilID} updated by ${actor.name}`);
        } else {
          if (!window.confirm(`Add new grade for ${pupilID}?`)) return;
          const docRef = doc(collection(schooldb, "PupilGrades"));
          await setDoc(docRef, {
            pupilID,
            className: cleanClass,
            subject: cleanSubject,
            teacher: actor.name,
            grade: newGradeValue,
            test: cleanTest,
            academicYear: cleanYear,
            schoolId,
            timestamp: serverTimestamp(),
            lastModifiedByAdminName: actor.name,
            lastModifiedByAdminID: actor.id,
            lastModifiedByRole: actor.role,
            lastModifiedByAdmin: serverTimestamp(),
          });
          await writeAuditLog({
            action: "ADD",
            pupilID,
            oldGrade: null,
            newGrade: newGradeValue,
            targetDocId: docRef.id,
          });
          alert(`New grade for ${pupilID} added by ${actor.name}`);
        }
      } else {
        alert("No valid change detected");
        return;
      }

      const nextPending = { ...updatedGrades };
      delete nextPending[pupilID];
      setUpdatedGrades(nextPending);
      await gradesStore.setItem(pendingKey, nextPending);
    } catch (err) {
      console.error(err);
      alert("Error performing action");
    } finally {
      setSubmitting(false);
    }
  };

  // --- 7. Download PDF ---
  const handleDownloadPDF = () => {
    if (pupils.length === 0) {
      alert("No data to generate PDF");
      return;
    }

    const pdf = new jsPDF({ orientation: "portrait", unit: "pt", format: "A4" });
    let startY = 30;
    pdf.setFontSize(16).setFont(pdf.getFont().fontName, "bold");
    pdf.text("Grades Audit Record (Admin View)", 40, startY);
    startY += 20;
    pdf.setFontSize(11).setFont(pdf.getFont().fontName, "normal");
    pdf.text(`Class: ${cleanClass}`, 40, startY);
    pdf.text(`Subject: ${cleanSubject}`, 200, startY);
    pdf.text(`Test: ${cleanTest}`, 350, startY);
    startY += 15;
    pdf.text(`Academic Year: ${cleanYear}`, 40, startY);
    pdf.text(`Teacher Filter: ${selectedTeacherName || "ALL"}`, 200, startY);
    startY += 25;

    const tableData = pupils
      .map((pupil, index) => {
        const gradeInfo = currentGrades[pupil.studentID];
        const hasPending = Object.prototype.hasOwnProperty.call(updatedGrades, pupil.studentID);
        if (gradeInfo?.grade === undefined && !hasPending) return null;
        const displayGrade = hasPending
          ? updatedGrades[pupil.studentID] === null
            ? "DELETED"
            : updatedGrades[pupil.studentID]
          : gradeInfo?.grade ?? "N/A";
        const submitter = hasPending
          ? actor.name
          : gradeInfo?.lastModifiedByAdminName || gradeInfo?.teacher || "N/A";
        return [index + 1, pupil.studentName, pupil.studentID, displayGrade, submitter];
      })
      .filter(Boolean);

    autoTable(pdf, {
      startY,
      head: [["#", "Student Name", "Student ID", "Grade", "Submitted / Edited By"]],
      body: tableData,
      theme: "striped",
      styles: { fontSize: 10, cellPadding: 5 },
      columnStyles: {
        0: { cellWidth: 30, halign: "center" },
        1: { cellWidth: 150 },
        2: { cellWidth: 70, halign: "center" },
        3: { cellWidth: 60, halign: "center", fontStyle: "bold" },
        4: { cellWidth: 120 },
      },
    });

    pdf.save(`Admin_Audit_${cleanClass}_${cleanSubject}_${cleanTest}_Grades.pdf`);
  };

  return (
    <div className="max-w-7xl mx-auto p-6 bg-white rounded-2xl shadow-xl relative">
      <h2 className="text-3xl font-bold mb-4 text-center text-blue-700">
        Admin Grade Audit & Management
      </h2>
      <p className="mb-6 text-gray-700 font-medium border-b pb-3">
        School ID: <span className="font-bold">{schoolId}</span> | Academic Year:{" "}
        <span className="font-bold">{cleanYear || "N/A"}</span> | Logged in as:{" "}
        <span className="font-bold text-blue-700">
          {actor.name} ({actor.id})
        </span>
      </p>

      {/* Selector Row */}
      <div className="flex gap-4 mb-6 items-end border p-3 rounded-lg bg-gray-50 flex-wrap">
        <div className="flex-1 min-w-[200px]">
          <label className="font-semibold text-gray-700 block mb-1">Academic Year:</label>
          <select
            value={academicYear}
            onChange={(e) => setAcademicYear(e.target.value)}
            className="w-full border border-gray-300 rounded-lg px-4 py-2 focus:ring-2 focus:ring-blue-400 bg-white shadow-sm font-semibold text-blue-900"
          >
            {academicYearOptions.length === 0 ? (
              <option value="">No years found</option>
            ) : (
              academicYearOptions.map((year, i) => (
                <option key={i} value={year}>
                  {year} {i === 0 ? "(Current / Latest)" : ""}
                </option>
              ))
            )}
          </select>
        </div>

        <div className="flex-1 min-w-[200px]">
          <label className="font-semibold text-gray-700 block mb-1">Filter by Teacher:</label>
          <select
            value={selectedTeacherName}
            onChange={(e) => setSelectedTeacherName(e.target.value)}
            className="w-full border border-gray-300 rounded-lg px-4 py-2 focus:ring-2 focus:ring-blue-400 bg-white shadow-sm"
          >
            <option value="">-- ALL TEACHERS --</option>
            {allTeachers.map((name, i) => (
              <option key={i} value={name}>
                {name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex-1 min-w-[200px]">
          <label className="font-semibold text-gray-700 block mb-1">Select Test:</label>
          <select
            value={selectedTest}
            onChange={(e) => setSelectedTest(e.target.value)}
            className="w-full border border-gray-300 rounded-lg px-4 py-2 focus:ring-2 focus:ring-green-400 bg-white shadow-sm"
          >
            {TESTS.map((test, i) => (
              <option key={i} value={test}>
                {test}
              </option>
            ))}
          </select>
        </div>

        <div className="flex-1 min-w-[200px]">
          <button
            type="button"
            onClick={handleDownloadPDF}
            className="w-full py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold transition-all shadow-md"
          >
            Download Current View PDF
          </button>
        </div>
      </div>

      {/* Class & Subject Tabs */}
      <div className="mb-6 border-t pt-4">
        <p className="font-semibold text-gray-700 mb-2">Filter by Class:</p>
        {assignments.length > 0 && (
          <div className="flex gap-2 flex-wrap mb-4">
            {assignments.map((a) => (
              <button
                type="button"
                key={a.className}
                className={`px-4 py-2 rounded-full text-sm font-medium transition-colors shadow-sm ${
                  selectedClass === a.className
                    ? "bg-blue-600 text-white shadow-blue-300"
                    : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                }`}
                onClick={() => {
                  setSelectedClass(a.className);
                  setSelectedSubject(a.subjects[0] || "");
                }}
              >
                {a.className}
              </button>
            ))}
          </div>
        )}
        {assignments.length > 0 && selectedClass && (
          <>
            <p className="font-semibold text-gray-700 mb-2 mt-4">
              Filter by Subject ({selectedClass}):
            </p>
            <div className="flex gap-2 flex-wrap">
              {assignments
                .find((a) => a.className === selectedClass)
                ?.subjects.map((subject, i) => (
                  <button
                    type="button"
                    key={i}
                    className={`px-4 py-2 rounded-full text-sm font-medium transition-colors shadow-sm ${
                      selectedSubject === subject
                        ? "bg-green-600 text-white shadow-green-300"
                        : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                    }`}
                    onClick={() => setSelectedSubject(subject)}
                  >
                    {subject}
                  </button>
                ))}
            </div>
          </>
        )}
      </div>

      {/* Pupils Table */}
      <h3 className="text-xl font-bold mt-8 mb-4 border-b pb-2 text-gray-800">
        Grades for: {cleanClass} - {cleanSubject} ({cleanTest}) | {cleanYear}
      </h3>
      <div className="overflow-x-auto shadow-lg rounded-xl">
        <table className="min-w-full divide-y divide-gray-200 text-sm">
          <thead className="bg-blue-50 text-blue-800 sticky top-0">
            <tr>
              <th className="px-4 py-3 text-left font-bold">#</th>
              <th className="px-4 py-3 text-left font-bold">Student Name</th>
              <th className="px-4 py-3 text-left font-bold">Student ID</th>
              <th className="px-4 py-3 text-center font-bold">Grade</th>
              <th className="px-4 py-3 text-left font-bold">Submitted / Edited By</th>
              <th className="px-4 py-3 text-center font-bold">Admin Action</th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-100">
            {pupils.length === 0 ? (
              <tr>
                <td colSpan="6" className="text-center py-8 text-gray-500 bg-gray-50">
                  No pupils found for {cleanClass} ({cleanYear}).
                </td>
              </tr>
            ) : (
              pupils.map((pupil, index) => {
                const gradeInfo = currentGrades[pupil.studentID];
                const displayGrade = getDisplayGrade(pupil.studentID);
                const isModified = Object.prototype.hasOwnProperty.call(
                  updatedGrades,
                  pupil.studentID
                );
                const isNewGrade = !gradeInfo && displayGrade !== "";
                const newGradeValue = updatedGrades[pupil.studentID];

                return (
                  <tr key={pupil.id} className="hover:bg-yellow-50 transition-colors">
                    <td className="px-4 py-3 text-center">{index + 1}</td>
                    <td className="px-4 py-3 font-medium">{pupil.studentName}</td>
                    <td className="px-4 py-3 text-gray-600">{pupil.studentID}</td>
                    <td className="px-4 py-3 text-center">
                      <input
                        type="number"
                        min="0"
                        max="100"
                        value={displayGrade}
                        onChange={(e) => handleGradeChange(pupil.studentID, e.target.value)}
                        className={`w-20 border px-2 py-1 rounded-md text-center focus:ring-2 focus:ring-red-400 transition-shadow ${
                          isModified ? "bg-red-100 border-red-500" : "border-gray-300"
                        }`}
                        disabled={submitting}
                      />
                    </td>
                    <td className="px-4 py-3 text-gray-600">
                      {isModified ? (
                        <span className="font-semibold text-orange-600">
                          {actor.name} ({actor.id})
                        </span>
                      ) : gradeInfo?.lastModifiedByAdminName ? (
                        <span>
                          {gradeInfo.lastModifiedByAdminName}
                          {gradeInfo.lastModifiedByAdminID
                            ? ` (${gradeInfo.lastModifiedByAdminID})`
                            : ""}
                        </span>
                      ) : (
                        gradeInfo?.teacher || (isNewGrade ? actor.name : "N/A")
                      )}
                    </td>
                    <td className="px-4 py-3 text-center">
                      {isModified || isNewGrade ? (
                        <button
                          type="button"
                          onClick={() => handleAdminAction(pupil.studentID)}
                          className={`px-3 py-1 text-xs rounded transition-colors font-semibold ${
                            submitting
                              ? "bg-gray-400 cursor-wait"
                              : newGradeValue === null && gradeInfo
                              ? "bg-red-600 hover:bg-red-700 text-white"
                              : "bg-orange-500 hover:bg-orange-600 text-white"
                          }`}
                          disabled={submitting}
                        >
                          {submitting
                            ? "Saving..."
                            : newGradeValue === null && gradeInfo
                            ? "DELETE"
                            : "SAVE"}
                        </button>
                      ) : (
                        <span className="text-gray-400 text-xs">No pending action</span>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default GradesAuditPage;