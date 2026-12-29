
import React from "react";

export default function Phnbc() {
    return (
        <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-gray-950 via-slate-900 to-gray-800 px-5 py-10">

            <style>{`
                @keyframes floatText {
                    0%, 100% {
                        transform: translateY(0);
                    }
                    50% {
                        transform: translateY(-12px);
                    }
                }

                @keyframes glowText {
                    0%, 100% {
                        text-shadow: 0 0 10px rgba(59,130,246,.2);
                    }
                    50% {
                        text-shadow: 0 0 30px rgba(59,130,246,.8);
                    }
                }

                @keyframes fadeIn {
                    from {
                        opacity: 0;
                        transform: scale(.9);
                    }
                    to {
                        opacity: 1;
                        transform: scale(1);
                    }
                }

                .animated-title {
                    animation: floatText 3s ease-in-out infinite,
                               glowText 2.5s ease-in-out infinite;
                }

                .animated-container {
                    animation: fadeIn 1s ease-out;
                }
            `}</style>

            <div className="animated-container w-full max-w-3xl text-center bg-white/5 backdrop-blur-xl border border-white/10 rounded-3xl p-8 md:p-14 shadow-2xl">

                <div className="text-6xl mb-8">
                    ⚠️
                </div>

                <h1 className="animated-title text-3xl sm:text-4xl md:text-6xl font-black text-blue-400 leading-tight">
                    YOUR DASHBOARD HAS NOT BEEN CREATED
                </h1>

                <div className="w-24 h-1 bg-blue-500 mx-auto rounded-full my-8"></div>

                <p className="text-gray-200 text-base md:text-xl leading-relaxed">
                    Your school dashboard is currently unavailable
                    because it has not yet been created or activated.
                </p>

                <p className="text-gray-400 mt-4 text-sm md:text-base">
                    Please contact the system administrator
                    for assistance and dashboard activation.
                </p>

                <div className="mt-10 bg-white/10 border border-white/10 rounded-2xl p-6">

                    <h2 className="text-white font-bold text-lg mb-4">
                        CONTACT ADMINISTRATOR
                    </h2>

                    <p className="text-gray-300 text-sm mb-2">
                        For assistance, please contact:
                    </p>

                    <p className="text-blue-400 font-semibold text-lg">
                        System Administrator
                    </p>

                      <p className="text-gray-400 text-sm mt-1">
                        Name: Leonard Sankoh Kargbo
                    </p>

                    <p className="text-gray-400 text-sm mt-3">
                        Phone: [+23278355416]
                    </p>

                  

                </div>

                <p className="text-gray-500 text-xs mt-8">
                    © {new Date().getFullYear()} School Management System.
                    All Rights Reserved.
                </p>

            </div>
        </div>
    );
}
