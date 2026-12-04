// AdminPanel.jsx
import React, { useState, useEffect } from "react";
import {
  MdDashboard,
  MdBook,
  MdPeople,
  MdAssignment,
  MdEdit,
  MdKeyboardArrowDown,
  MdPerson,
  MdAttachMoney,
  MdMenuBook,
  MdAssignmentTurnedIn,
  MdBarChart,
  MdFormatListBulleted,
  MdDescription,
  MdTrendingUp,
  MdWarning,
  MdCheckCircle,
  MdRemoveCircle,
} from "react-icons/md";
import Registration from "../Voters/Registration";
import ClassRegistration from "./ClassRegistration";
import LoginAuditPage from "./LoginAuditPage";
import FeeReceipt from "../FeeReceipt.jsx/FeeReceipt";
import FeesCostPage from "../FeeReceipt.jsx/FeesCostPage";
import FeesDashboard from "../Dashboard/FeesDsahboard";
import GradeADashboard from "../PupilsPage/GradeADashboard";
import ResultDashboard from "../PupilsPage/ResultDashboard";
import SubjectPage from "../SubjectPage/SubjectPage";
import TeacherAssignmentPage from "../TeacherAssignment/TeacherAssignmentPage";
import TeacherRegistration from "../Voters/TeacherRegistration";
import TeacherPupilsPage from "../TeacherAssignment/TeacherPupilsPage";
import GradeSheetPage from "../TeacherAssignment/GradeSheetPage";
import SubGradeMatrixPage from "../TeacherAssignment/SubGradeMatrixPage";
import ClassFullTermMatrixPage from "../TeacherAssignment/ClassFullTermMatrixPage";
import ReportCardTermly from "../PupilsPage/ReportCardTermly";
import GeneralReportCard from "../PupilsPage/GeneralReportCard";
import TestResultSheet from "../PupilsPage/TestResultSheet";
import TestResultSheetAdvance from "../PupilsPage/TestResultSheetAdvance";
import SchoolRegistration from "../CeoPanel/SchoolRegistration"
import AdminForm from "../CeoPanel/AdminForm"
import RegDashboard from "../Dashboard/RegDashboard"
import StudentFilterPage from "../Voters/StudentFilterPage";
import StudentIDCards from "../Voters/StudentIDCards";
import NationalResultPage from "../CeoPanel/NationalResultPage";
import BECEStatementOfResult from "../CeoPanel/BECEStatementOfResult";
import TeacherAssignmentReport from "../TeacherAssignment/TeacherAssignmentReport";
import TeacherPupilsPageAdmin from "../TeacherAssignment/TeacherPupilsPageAdmin";
import ExamUploader from "./PastQuestionUpload";
import SchoolLibraryUpload from "./SchoolLibraryUpload";
import PupilIDCard from "../Voters/PupilIDCard";
import IDCardPage from "../Voters/IDCardPage";
import LogoutPage from "./LogoutPage"
import AttendancePage from "../Voters/AttendancePage"
import StaffAttendance from "../TeacherAssignment/StaffAttendance";
import StaffClocking from "../TeacherAssignment/StaffClocking";
import TimetableEntry from "../TeacherAssignment/TimetableEntry";
import TimeTableTeacherAtt from "../TeacherAssignment/TimeTableTeacherAtt";
import TimeTableDailyAttendanceReport from "../TeacherAssignment/TimeTableDailyAttendanceReport";
import TimeTableTeacherReport from "../TeacherAssignment/TimeTableTeacherReport";
import TermResult from "../TeacherAssignment/TermResult";
import YearlyResult from "../TeacherAssignment/YearlyResult";
import YearlyGeneralReportCard from "../TeacherAssignment/YearlyGeneralReportCard";
import TeacherClassReport from "../TeacherAssignment/TeacherClassReport";
import ClassPromotion from "../Voters/ClassPromotion";
import BulkReg from "../Voters/BulkRegistration";
import ClassDelete from "../Voters/ClassDelete";
import AncillaryReceiptForm from "../FeeReceipt.jsx/AncillaryReceiptForm";
import PreviousFees from "../FeeReceipt.jsx/PreviousFees";
import WASCEForm from "../Voters/WASCEForm";
import TeacherIDCards from "../Staff/TeacherIDCardsHaffizeen";
import StaffIDCardBackYaweh from "../Staff/StaffIDCardBackYaweh";
import StaffAttendanceScanner from "../Staff/StaffAttendanceScannerHaffizeenSecondary";
import StaffAttendanceRecords from "../Staff/StaffAttendanceRecords";
import StaffPayroll from "../Staff/StaffPayroll";
import PupilIDCardScan from "../PupilsPage/PupilIDCardScanShaikTaisNursery";
import PupilIDCardScanShaikTaisPrimary from "../PupilsPage/PupilIDCardScanShaikTaisPrimary";
import PupilIDCardScanShaikTaisJuniorSec from "../PupilsPage/PupilIDCardScanShaikTaisJuniorSec";
import PupilIDCardScanSenior from "../PupilsPage/PupilIDCardScanShaikTaisSenior";
import PupilIDCardBack from "../PupilsPage/PupilIDCardBackSheikhPrimary";
import PupilAttendanceScanner from "../PupilsPage/PupilAttendanceScannerHaffizeenSenior";
import PupilAttendanceLogs from "../PupilsPage/PupilAttendanceLogs";
import PupilPhotoManager from "../Voters/PupilPhotoManager";
import PupilPhotoEditor from "../Voters/PupilPhotoEditor";
import ManualAttendance from "../PupilsPage/ManualAttendance";
import TeacherPhotoEditor from "../Voters/TeacherPhotoEditor";
import TeacherPhotoManager from "../Voters/TeacherPhotoManager";
import AttendanceDashboard from "../Dashboard/AttendanceDashboard";
import StaffAttendanceReport from "../Staff/StaffAttendanceReport";
import AttendanceReport from "../Dashboard/AttendanceReports";
import AdminDocumentViewer from "../TeacherAssignment/AdminDocumentViewer";
import AdminTheoryQuestionsViewer from "../TeacherAssignment/AdminTheoryQuestionsViewer";




// --- Navigation Items ---
const NAV_ITEMS = [
  {
    key: "AttendanceDashboard",
    label: "Pupil Attendance",
    icon: <MdWarning />, // 📖
  },
     {
    key: "attendanceReport",
    label: "Attendance Report",
    icon: <MdEdit />,
    children: [
      { key: "AttendanceReport", label: " Pupils Attendance", icon: <MdPerson /> },
      { key: "StaffAttendanceReport", label: " Staff Attendance", icon: <MdPerson /> },
    ],
  },

    //  {
    //   key: "LoginAuditPage",
    //   label: "LoginAuditPage",
    //   icon: <MdWarning />, // 📖
    // },

    //  {
    //   key: "GradeADashboard",
    //   label: "Grade A Pupils",
    //   icon: <MdWarning />, // 📖
    // },
     {
      key: "ResultDashboard",
      label: "Results Dashboard",
      icon: <MdWarning />, // 📖
    },
  
  {
    key: "forms",
    label: "Registeration",
    icon: <MdEdit />,
    children: [
      { key: "Form", label: " Pupils", icon: <MdPerson /> },
      { key: "class", label: "Class", icon: <MdPerson /> },
      { key: "classList", label: "Class List", icon: <MdPerson /> },
    //   { key: "AdminForm", label: " AdminForm", icon: <MdPerson /> },
    //   { key: "SchoolRegistration", label: " SchoolRegistration", icon: <MdPerson /> },
      { key: "ClassPromotion", label: " ClassPromotion", icon: <MdPerson /> },
      { key: "BulkReg", label: " BulkReg", icon: <MdPerson /> },
      { key: "ClassDelete", label: " ClassDelete", icon: <MdPerson /> },


    ],
  },
  {
    key: "fees",
    label: "Fees",
    icon: <MdEdit />,
    children: [
      { key: "fees", label: " PupilsFees", icon: <MdPerson /> },
      { key: "PreviousFees", label: " PreviousFees", icon: <MdPerson /> },
      { key: "feesCost", label: " feesUpdate", icon: <MdPerson /> },
      { key: "AncillaryReceiptForm", label: " Other Chargers Receipt", icon: <MdPerson /> },

    ],
  },
  {
    key: "Staff",
    label: "staff",
    icon: <MdBarChart />,
    children: [
      { key: "TeacherRegistration", label: "Teacher Regis", icon: <MdPerson /> },
      { key: "subjects", label: "Subjects", icon: <MdPerson /> },
      { key: "TeacherAssignment", label: "Teacher Assignment", icon: <MdPerson /> },
      { key: "TeacherAssignmentReport", label: "Teacher Assignment Report ", icon: <MdPerson /> },
      { key: "TeacherClassReport", label: " TeacherClassReport", icon: <MdPerson /> },
      { key: "PastQuestions", label: "Upload Past Questions ", icon: <MdPerson /> },
      { key: "SchoolLibraryUpload", label: "SchoolLibrary Upload ", icon: <MdPerson /> },



    ],
  },
  {
    key: "results",
    label: "Pupils Results",
    icon: <MdBarChart />,
    children: [
      // { key: "GradeSheetPage", label: "Submitted Grades", icon: <MdPerson /> },
      { key: "TeacherPupilsPageAdmin", label: "TeacherPupilsGrade", icon: <MdPerson /> },
      // { key: "SubGradeMatrixPage", label: "Sub Grade Sheet", icon: <MdPerson /> },
      // { key: "ClassFullTermMatrixPage", label: "Term Grade Sheet", icon: <MdPerson /> },
     { key: "TestResultSheetAdvance", label: "TestResultSheetAdvance", icon: <MdPerson /> },
         { key: "TestResultSheet", label: "Test Result Sheet", icon: <MdPerson /> },
      { key: "ReportCardTermly", label: "ReportCard Termly", icon: <MdPerson /> },
      { key: "GeneralReportCard", label: "ReportCard Yearly", icon: <MdPerson /> },
      { key: "TermResult", label: "TermResult GradeSheet", icon: <MdPerson /> },
      { key: "YearlyResult", label: "Yearly GradeSheet", icon: <MdPerson /> },
      { key: "YearlyGeneralReportCard", label: "YearlyGeneralReportCard", icon: <MdPerson /> },

    ],
  },
  // {
  //   key: "NationalResults",
  //   label: "National Results",
  //   icon: <MdBarChart />,
  //   children: [
  //     { key: "beceResult", label: "Bece Result Entering", icon: <MdPerson /> },
  //     { key: "beceReport", label: "Bece Result Report", icon: <MdPerson /> },
  //     { key: "WASCEForm", label: "Wasce Entering", icon: <MdPerson /> },


  //   ],
  // },
  {
    key: "editPhotos",
    label: "Edit id card photos",
    icon: <MdBarChart />,
    children: [
      { key: "TeacherPhotoManager", label: "Teacher Zoom & Crop", icon: <MdPerson /> },
      { key: "TeacherPhotoEditor", label: "Remove Bg", icon: <MdPerson /> },
      { key: "PupilPhotoManager", label: "Pupil Zoom & Crop", icon: <MdPerson /> },
      { key: "PupilPhotoEditor", label: "Remove Bg pupil", icon: <MdPerson /> },
    ],
  },
  {
    key: "qrcode-Pupil",
    label: "Qr code Attendance-Pupil",
    icon: <MdBarChart />,
    children: [
      { key: "PupilIDCardScan", label: "Pupil Card Nursery", icon: <MdPerson /> },
      { key: "PupilIDCardScanShaikTaisPrimary", label: "Pupil Card Primary", icon: <MdPerson /> },
      { key: "PupilIDCardScanShaikTaisJuniorSec", label: "Junior Sec", icon: <MdPerson /> },
      { key: "PupilIDCardScanSenior", label: "Pupil Card Senior", icon: <MdPerson /> },
      { key: "PupilIDCardBack", label: "Pupil Card Back", icon: <MdPerson /> },
      { key: "PupilAttendanceScanner", label: "Attendance Scanner", icon: <MdPerson /> },
      { key: "PupilAttendanceLogs", label: "Pupil Attendance Logs", icon: <MdPerson /> },
    ],
  },
  {
    key: "qrcode-Staff",
    label: "Qr code Attendance-Staff",
    icon: <MdBarChart />,
    children: [
      // { key: "TeacherIDCards", label: "Teacher IDCards", icon: <MdPerson /> },
      // { key: "StaffIDCardBackYaweh", label: "Teacher IDCards Back", icon: <MdPerson /> },
      { key: "StaffAttendanceScanner", label: "Staff Attendance Scanner", icon: <MdPerson /> },
      { key: "StaffPayroll", label: "Staff Payrole", icon: <MdPerson /> },
      { key: "StaffAttendanceRecords", label: "Staff Attendance Records", icon: <MdPerson /> },
    ],
  },
  {
    key: "Upload-Questions",
    label: "Upload Questions",
    icon: <MdBarChart />,
    children: [
      { key: "AdminDocumentViewer", label: "Bulk Question", icon: <MdPerson /> },
      { key: "AdminTheoryQuestionsViewer", label: "Theory", icon: <MdPerson /> },
   
    ],
  },
  {
    key: "timetable",
    label: "TimeTable",
    icon: <MdBarChart />,
    children: [
      { key: "TimetableEntry", label: "TimetableEntry", icon: <MdPerson /> },
      { key: "TimeTableTeacherAtt", label: "TimeTableTeacherAtt", icon: <MdPerson /> },
      { key: "TimeTableDailyAttendanceReport", label: "DailyAttendanceReport", icon: <MdPerson /> },
      { key: "TimeTableTeacherReport", label: "MonthlyAttendanceReport", icon: <MdPerson /> },

    ],
  },

  {
    key: "LogoutPage",
    label: "Logout",
    icon: <MdWarning />, // 📖
  },

];

// --- Button component ---
const Button = ({ variant = "default", onClick, className = "", children }) => {
  let baseStyles =
    "inline-flex items-center justify-start whitespace-nowrap rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-indigo-950 disabled:pointer-events-none disabled:opacity-50";
  let variantStyles =
    variant === "default"
      ? "bg-indigo-600 text-white shadow hover:bg-indigo-700"
      : "hover:bg-indigo-100 hover:text-indigo-700 text-gray-700";

  return (
    <button onClick={onClick} className={`${baseStyles} ${variantStyles} ${className} h-9 px-4 py-2`}>
      {children}
    </button>
  );
};

// --- Placeholder Dashboard ---
const Dashboard = () => (
  <div className="p-6 bg-white rounded-xl shadow-md">
    <h2 className="text-2xl font-semibold text-gray-800">Welcome to Admin Dashboard!</h2>
    <p className="mt-2 text-gray-600">Select an item from the sidebar to get started.</p>
  </div>
);

// --- Main Admin Panel ---
function AdminPanel() {
  const [activeTab, setActiveTab] = useState("dashboard");
  const [openDropdown, setOpenDropdown] = useState(null);
  const [openNestedDropdowns, setOpenNestedDropdowns] = useState({});
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const toggleNestedDropdown = (key) => {
    setOpenNestedDropdowns((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const renderNavItems = (items, level = 0) =>
    items.map((item) => (
      <div key={item.key} className={level > 0 ? `pl-${level * 4} pt-1` : ""}>
        {item.children ? (
          <>
            <Button
              variant={openNestedDropdowns[item.key] ? "default" : "ghost"}
              onClick={() => toggleNestedDropdown(item.key)}
              className={`w-full justify-start flex items-center gap-2 py-2 ${level === 0 ? "text-base" : "text-sm"}`}
            >
              {item.icon} {item.label}
              <MdKeyboardArrowDown
                size={16}
                className={`ml-auto transition-transform ${openNestedDropdowns[item.key] ? "rotate-180" : ""}`}
              />
            </Button>
            {openNestedDropdowns[item.key] && <div className="space-y-1">{renderNavItems(item.children, level + 1)}</div>}
          </>
        ) : (
          <Button
            variant={activeTab === item.key ? "default" : "ghost"}
            onClick={() => setActiveTab(item.key)}
            className={`w-full justify-start flex items-center gap-2 py-1 ${level === 0 ? "text-base" : "text-sm"}`}
          >
            {item.icon} {item.label}
          </Button>
        )}
      </div>
    ));

  const renderContent = () => {
    switch (activeTab) {
      case "dashboard": return <RegDashboard />;
      case "AttendanceDashboard": return <AttendanceDashboard />;
          case "AttendanceReport": return <AttendanceReport />;
        case "StaffAttendanceReport": return <StaffAttendanceReport />;
         case "GradeADashboard": return <GradeADashboard />;
      case "ResultDashboard": return <ResultDashboard />;
      case "Form": return <Registration />;
      case "class": return <ClassRegistration />;
      case "classList": return <StudentFilterPage />;
      case "StudentIDCards": return <StudentIDCards />;
      case "fees": return <FeeReceipt />;
      case "feesCost": return <FeesCostPage />;
      case "TeacherRegistration": return <TeacherRegistration />;
      case "subjects": return <SubjectPage />;
      case "TeacherAssignment": return <TeacherAssignmentPage />;
      case "TeacherPupilsPage": return <TeacherPupilsPage />;
      case "SubGradeMatrixPage": return <SubGradeMatrixPage />;
      case "ClassFullTermMatrixPage": return <ClassFullTermMatrixPage />;
      case "TermResult": return <TermResult />;
      case "YearlyResult": return <YearlyResult />;
      case "GradeSheetPage": return <GradeSheetPage />;
      case "ReportCardTermly": return <ReportCardTermly />;
      case "GeneralReportCard": return <GeneralReportCard />;
      case "AdminForm": return <AdminForm />;
      case "beceResult": return <NationalResultPage />;
      case "beceReport": return <BECEStatementOfResult />;
      case "WASCEForm": return <WASCEForm />;
      case "TeacherAssignmentReport": return <TeacherAssignmentReport />;
      case "TeacherPupilsPageAdmin": return <TeacherPupilsPageAdmin />;
      case "PastQuestions": return <ExamUploader />;
      case "SchoolLibraryUpload": return <SchoolLibraryUpload />;
      case "PupilIDCard": return <PupilIDCard />;
      case "IDCardPage": return <IDCardPage />;
      case "schoolreg": return <SchoolRegistration />;
      case "staffAttendance": return <StaffAttendance />;
      case "pupilAttendance": return <AttendancePage />;
      case "staffClockin": return <StaffClocking />;
      case "TimetableEntry": return <TimetableEntry />;
      case "TimeTableTeacherAtt": return <TimeTableTeacherAtt />;
      case "TimeTableDailyAttendanceReport": return <TimeTableDailyAttendanceReport />;
      case "TimeTableTeacherReport": return <TimeTableTeacherReport />;
      case "LogoutPage": return <LogoutPage />;
      case "YearlyGeneralReportCard": return <YearlyGeneralReportCard />;
      case "SchoolRegistration": return <SchoolRegistration />;
      case "ClassPromotion": return <ClassPromotion />;
      case "BulkReg": return <BulkReg />;
      case "ClassDelete": return <ClassDelete />;
      case "TeacherClassReport": return <TeacherClassReport />;
      case "AncillaryReceiptForm": return <AncillaryReceiptForm />;
      case "PreviousFees": return <PreviousFees />;
      case "TeacherIDCards": return <TeacherIDCards />;
      case "StaffIDCardBackYaweh": return <StaffIDCardBackYaweh />;
      case "StaffAttendanceScanner": return <StaffAttendanceScanner />;
      case "StaffAttendanceRecords": return <StaffAttendanceRecords />;
      case "StaffPayroll": return <StaffPayroll />;
      case "PupilIDCardScan": return <PupilIDCardScan />;
      case "PupilIDCardScanSenior": return <PupilIDCardScanSenior />;
      case "PupilIDCardBack": return <PupilIDCardBack />;
      case "PupilAttendanceScanner": return <PupilAttendanceScanner />;
      case "PupilAttendanceLogs": return <PupilAttendanceLogs />;
            case "ManualAttendance": return <ManualAttendance />;
      case "TeacherPhotoManager": return <TeacherPhotoManager />;
      case "TeacherPhotoEditor": return <TeacherPhotoEditor />;
        case "PupilPhotoManager": return <PupilPhotoManager />;
      case "PupilPhotoEditor": return <PupilPhotoEditor />;
      case "LoginAuditPage": return <LoginAuditPage />;
          case "TestResultSheet": return <TestResultSheet />;
      case "TestResultSheetAdvance": return <TestResultSheetAdvance />;
         case "AdminDocumentViewer": return <AdminDocumentViewer />;
      case "AdminTheoryQuestionsViewer": return <AdminTheoryQuestionsViewer />;
      case "PupilIDCardScanShaikTaisPrimary": return <PupilIDCardScanShaikTaisPrimary />;
      case "PupilIDCardScanShaikTaisJuniorSec": return <PupilIDCardScanShaikTaisJuniorSec />;





      default: return <Placeholder title={activeTab} />;
    }
  };

  return (
    <div className="flex h-screen bg-gray-50 font-sans">
      {/* Sidebar */}
      <div
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-white p-4 border-r border-gray-200 shadow-lg transform transition-transform duration-300 
        ${sidebarOpen ? "translate-x-0" : "-translate-x-full"} md:translate-x-0 md:static md:block`}
      >
        <h2 className="text-3xl font-bold text-indigo-700 mb-6">Admin Panel</h2>
        <div className="space-y-2 flex-grow">
          <Button
            variant={activeTab === "dashboard" ? "default" : "ghost"}
            onClick={() => setActiveTab("dashboard")}
            className="w-full justify-start flex items-center gap-2 text-base py-2 mb-2"
          >
            <MdDashboard /> Dashboard
          </Button>
          {renderNavItems(NAV_ITEMS)}
        </div>
      </div>

      {/* Overlay on mobile */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black bg-opacity-40 z-30 md:hidden"
          onClick={() => setSidebarOpen(false)}
        ></div>
      )}

      {/* Main Content */}
      <div className="flex-1 p-2 overflow-y-auto bg-gray-100">
        {/* Toggle Button (mobile only) */}
        <div className="flex items-center justify-between mb-6 md:hidden">
          <Button variant="default" onClick={() => setSidebarOpen(!sidebarOpen)}>
            {sidebarOpen ? "Close Menu" : "Open Menu"}
          </Button>
        </div>

        {renderContent()}
      </div>
    </div>
  );
}

export default AdminPanel;
