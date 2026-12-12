
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
} from "react-router-dom";

import "./index.css";
import App from "./App";
import LoginPage from "./auth/LoginPage";
import DashboardPage from "./dashboard/DashboardPage";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        {/* Public clinic website */}
        <Route path="/" element={<App />} />

        {/* Password recovery page */}
        <Route path="/reset-password" element={<App />} />

        {/* Login page */}
        <Route path="/login" element={<LoginPage />} />

        {/* Protected dashboard */}
        <Route path="/dashboard/*" element={<DashboardPage />} />

        {/* Redirect unknown routes */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  </StrictMode>
);
