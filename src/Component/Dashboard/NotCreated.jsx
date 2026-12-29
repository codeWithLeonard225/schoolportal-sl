// Component/Admin/Phnbc.jsx
import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../Security/AuthContext";

const RegDashboard = () => {
  const navigate = useNavigate();
  const { setUser } = useAuth();
  const [countdown, setCountdown] = useState(5);

  useEffect(() => {
    // Clear login session
    localStorage.removeItem("schoolUser");
    sessionStorage.clear();
    setUser(null);

    // Countdown
    const countdownInterval = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          clearInterval(countdownInterval);
          return 0;
        }

        return prev - 1;
      });
    }, 1000);

    // Redirect to login page after 5 seconds
    const redirectTimer = setTimeout(() => {
      navigate("/", { replace: true });
    }, 10000);

    return () => {
      clearInterval(countdownInterval);
      clearTimeout(redirectTimer);
    };
  }, [navigate, setUser]);

  // Manual redirect
  const goToLogin = () => {
    localStorage.removeItem("schoolUser");
    sessionStorage.clear();
    setUser(null);
    navigate("/", { replace: true });
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4 py-8">
      <div className="bg-white shadow-xl rounded-2xl p-8 max-w-md w-full text-center">

        {/* Warning Icon */}
        <div className="flex justify-center mb-5">
          <div className="w-20 h-20 flex items-center justify-center rounded-full bg-amber-100">
            <span className="text-4xl">⚠️</span>
          </div>
        </div>

        {/* Title */}
        <h1 className="text-2xl font-bold text-gray-800 mb-3">
          Dashboard Not Created
        </h1>

        {/* Message */}
        <p className="text-gray-600 leading-relaxed mb-6">
          Your dashboard has not been created yet.
          Please contact the developer for assistance.
        </p>

        {/* Developer Details */}
        <div className="bg-gray-50 border border-gray-200 rounded-xl p-5 mb-6">
          <p className="text-sm text-gray-500 mb-2">
            Contact Developer
          </p>

          <h2 className="font-bold text-gray-800 text-lg mb-2">
            Leonard Sankoh Kargbo
          </h2>

          <a
            href="tel:+23278355416"
            className="text-blue-600 font-semibold hover:underline"
          >
            +232 78 355 416
          </a>
        </div>

        {/* Countdown */}
        <div className="mb-5">
          <p className="text-sm text-gray-500">
            Returning to login page in
          </p>

          <div className="text-4xl font-bold text-blue-600 my-2">
            {countdown}
          </div>

          <p className="text-xs text-gray-400">
            Please wait...
          </p>
        </div>

        {/* Progress Bar */}
        <div className="w-full bg-gray-200 rounded-full h-2 mb-6 overflow-hidden">
          <div
            className="bg-blue-600 h-2 rounded-full transition-all duration-1000"
            style={{
              width: `${((5 - countdown) / 5) * 100}%`,
            }}
          />
        </div>

        {/* Return Button */}
        <button
          onClick={goToLogin}
          className="w-full bg-gray-900 text-white py-3 rounded-lg font-semibold hover:bg-gray-700 transition duration-200"
        >
          Go Back to Login
        </button>

      </div>
    </div>
  );
};

export default RegDashboard;
