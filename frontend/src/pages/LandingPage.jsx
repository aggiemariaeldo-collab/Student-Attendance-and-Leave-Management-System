import React, { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import './LandingPage.css'

export default function LandingPage() {
  const navigate = useNavigate()

  // No automatic redirect — user must click Continue to proceed to login.
  useEffect(() => {
    return () => {}
  }, [])
  return (
    <div className="landing-root">
      <div className="landing-decor">
        <div className="wave wave1" />
        <div className="wave wave2" />
      </div>
      <div className="landing-content">
        <section className="hero-grid" role="region" aria-label="Hero">
          <div className="hero-left">
            <h1 className="landing-title">Student Attendance and Leave Management System</h1>
            <p className="landing-sub">Rajagiri College of Management and Applied Sciences</p>
            <div className="landing-actions">
              <button
                className="landing-continue"
                onClick={() => {
                  const el = document.querySelector('.landing-card')
                  if (el) {
                    el.style.transition = 'opacity .28s ease, transform .28s ease'
                    el.style.opacity = '0'
                    el.style.transform = 'translateY(-10px)'
                    setTimeout(() => navigate('/login'), 260)
                    return
                  }
                  navigate('/login')
                }}
              >
                Continue
              </button>
            </div>
          </div>
          <aside className="hero-right" aria-hidden>
            <div className="landing-logo-wrapper" role="img" aria-label="Attendance and Leave logo">
              <div className="landing-logo" title="Attendance and Leave">
                {/* Composite SVG: clipboard + check */}
                <svg width="140" height="140" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden>
                  <rect x="6" y="8" width="40" height="48" rx="4" fill="#ffffff" stroke="#dbeeff" />
                  <rect x="10" y="4" width="32" height="8" rx="2" fill="#0b4a8b" />
                  <rect x="46" y="18" width="12" height="18" rx="2" fill="#fef3c7" stroke="#fcd34d"/>
                  <path d="M20 32l6 6 12-14" stroke="#10b981" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/>
                  <circle cx="52" cy="12" r="3" fill="#fcd34d"/>
                </svg>
              </div>
            </div>
          </aside>
        </section>
      </div>

      {/* About section placed after hero + popup */}
      <div className="about-section" aria-labelledby="about-heading">
        <h2 id="about-heading" className="about-title">About the System</h2>
        <div className="about-grid">
          <article className="about-card">
            <div className="about-icon" aria-hidden>📊</div>
            <h3 className="about-card-title">Attendance Tracking</h3>
            <p className="about-card-text">
              Our Attendance Tracking system allows staff to mark student attendance easily and accurately.
              Attendance is recorded period-wise and stored securely in the database.
              Batch coordinators can view total students, present and absent counts, and analyze attendance using charts and reports.
              The system ensures transparency and real-time updates for effective academic monitoring.
            </p>
          </article>
          <article className="about-card">
            <div className="about-icon" aria-hidden>📝</div>
            <h3 className="about-card-title">Leave Tracking</h3>
            <p className="about-card-text">
              The Leave Tracking module allows students to submit leave requests through the system.
              Only students are permitted to send leave requests. These requests are reviewed and approved by authorized staff or administrators.
              All leave records are stored digitally to maintain accurate attendance data and proper documentation.
            </p>
          </article>
        </div>
      </div>
    </div>
  )
}


