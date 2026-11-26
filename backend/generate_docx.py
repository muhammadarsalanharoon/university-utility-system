import docx
from docx.shared import Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH

doc = docx.Document()

# Title
title = doc.add_heading('Final Year Project Proposal', 0)
title.alignment = WD_ALIGN_PARAGRAPH.CENTER

doc.add_paragraph('Project Title: Smart University Utility System').bold = True
doc.add_paragraph('Institution: University of Swabi').bold = True
doc.add_paragraph('')

# Section 1
doc.add_heading('1. Introduction', level=1)
doc.add_paragraph('Managing campus utilities—such as student attendance, lab equipment, and library resources—is traditionally a manual, time-consuming, and error-prone process. The Smart University Utility System is a comprehensive, centralized platform designed to digitize and automate these core academic workflows. By leveraging modern web technologies and AI-based facial recognition, this system aims to bring unprecedented efficiency, transparency, and accountability to the university campus.')

# Section 2
doc.add_heading('2. Problem Statement', level=1)
doc.add_paragraph('Currently, the University of Swabi relies on disparate and often paper-based methods for managing daily student and staff interactions:')
doc.add_paragraph('1. Attendance Tracking: Manual roll-calls are slow, prone to proxy attendance, and difficult to analyze for trends.')
doc.add_paragraph('2. Resource Management: The library and lab departments struggle with tracking borrowed books and high-value lab equipment, resulting in misplaced items and scheduling conflicts.')
doc.add_paragraph('3. Lack of Centralization: Students and faculty must navigate different physical offices or disjointed systems to view schedules, book equipment, or check resource availability.')

# Section 3
doc.add_heading('3. Project Objectives', level=1)
doc.add_paragraph('The primary objective of this project is to develop a unified, cloud-ready web application that solves the aforementioned problems. Specific goals include:')
p = doc.add_paragraph(style='List Bullet')
p.add_run('Automated Attendance: ').bold = True
p.add_run('Introduce secure, location-aware QR codes and AI facial recognition to instantly and accurately record attendance.')
p = doc.add_paragraph(style='List Bullet')
p.add_run('Centralized Booking: ').bold = True
p.add_run('Create a digital catalog for lab equipment and library resources with an automated approval and tracking workflow.')
p = doc.add_paragraph(style='List Bullet')
p.add_run('Real-time Analytics: ').bold = True
p.add_run('Provide role-specific dashboards (Admin, Lecturer, Student) with real-time KPIs and trend analysis.')
p = doc.add_paragraph(style='List Bullet')
p.add_run('Modern User Experience: ').bold = True
p.add_run('Deliver a fast, responsive, and highly aesthetic user interface that encourages adoption among students and staff.')

# Section 4
doc.add_heading('4. Proposed Solution & Key Modules', level=1)

doc.add_heading('4.1. Smart Attendance & Monitoring Module', level=2)
p = doc.add_paragraph(style='List Bullet')
p.add_run('Geo-fenced QR Attendance: ').bold = True
p.add_run('Lecturers generate time-limited QR codes. Students scan these codes using the student portal, which verifies their physical location (geo-fencing) before marking attendance.')
p = doc.add_paragraph(style='List Bullet')
p.add_run('Face Recognition Attendance: ').bold = True
p.add_run('A fallback/alternative system where AI matches live camera feeds against pre-enrolled student facial data.')
p = doc.add_paragraph(style='List Bullet')
p.add_run('Comprehensive Reporting: ').bold = True
p.add_run('Automated generation of attendance sheets and early-warning alerts for students falling below the required percentage.')

doc.add_heading('4.2. Equipment Management Module', level=2)
p = doc.add_paragraph(style='List Bullet')
p.add_run('Digital Catalog: ').bold = True
p.add_run('A searchable, filterable grid of available lab equipment.')
p = doc.add_paragraph(style='List Bullet')
p.add_run('Reservation Workflow: ').bold = True
p.add_run('Students request time slots for specific items; Lab Technicians or HODs approve/reject these requests through a centralized management table.')
p = doc.add_paragraph(style='List Bullet')
p.add_run('Inventory Tracking: ').bold = True
p.add_run('Real-time visibility into what is available, what is in use, and what is overdue.')

doc.add_heading('4.3. Library Resource Module', level=2)
p = doc.add_paragraph(style='List Bullet')
p.add_run('Book Catalog: ').bold = True
p.add_run('Browsable library inventory with cover images, genre tags, and availability status.')
p = doc.add_paragraph(style='List Bullet')
p.add_run('Borrowing System: ').bold = True
p.add_run('Students can securely borrow books and track their due dates through a structured "My Borrowings" dashboard.')
p = doc.add_paragraph(style='List Bullet')
p.add_run('Overdue Management: ').bold = True
p.add_run('Automated calculation of fines and visual warnings for overdue items.')

doc.add_heading('4.4. Role-Based Access Control (RBAC)', level=2)
p = doc.add_paragraph(style='List Bullet')
p.add_run('Super Admin & HOD: ').bold = True
p.add_run('Full system oversight, analytic dashboards, and final approval authority.')
p = doc.add_paragraph(style='List Bullet')
p.add_run('Lecturers: ').bold = True
p.add_run('Session creation, attendance management.')
p = doc.add_paragraph(style='List Bullet')
p.add_run('Students: ').bold = True
p.add_run('Attendance marking, booking capabilities, and personal status tracking.')

# Section 5
doc.add_heading('5. Technology Stack & Methodology', level=1)
doc.add_paragraph('The project will be developed using a modern, decoupled Full-Stack architecture to ensure scalability and maintainability.')

doc.add_paragraph('Backend Architecture:').bold = True
p = doc.add_paragraph(style='List Bullet')
p.add_run('Framework: ').bold = True
p.add_run('Python FastAPI')
p = doc.add_paragraph(style='List Bullet')
p.add_run('Database: ').bold = True
p.add_run('PostgreSQL & Redis')
p = doc.add_paragraph(style='List Bullet')
p.add_run('AI/ML: ').bold = True
p.add_run('OpenCV and face_recognition library')
p = doc.add_paragraph(style='List Bullet')
p.add_run('Security: ').bold = True
p.add_run('JSON Web Tokens (JWT)')

doc.add_paragraph('Frontend Architecture:').bold = True
p = doc.add_paragraph(style='List Bullet')
p.add_run('Framework: ').bold = True
p.add_run('React.js (Vite)')
p = doc.add_paragraph(style='List Bullet')
p.add_run('Styling: ').bold = True
p.add_run('Tailwind CSS, Glassmorphism UI, Framer Motion')
p = doc.add_paragraph(style='List Bullet')
p.add_run('Data Visualization: ').bold = True
p.add_run('Recharts (Area, Bar, Pie, Line charts)')

# Section 6
doc.add_heading('6. Project Timeline (Estimated)', level=1)
doc.add_paragraph('1. Phase 1: Research & Prototyping – Requirements gathering, UI/UX design.')
doc.add_paragraph('2. Phase 2: Backend & Database Development – API development, RBAC, schemas.')
doc.add_paragraph('3. Phase 3: Frontend Development – Dashboards, routing, integrations.')
doc.add_paragraph('4. Phase 4: AI & Features – Face Recognition and Geo-fencing logic.')
doc.add_paragraph('5. Phase 5: Testing & Deployment – End-to-end testing, cloud hosting.')

# Section 7
doc.add_heading('7. Conclusion', level=1)
doc.add_paragraph('The Smart University Utility System will serve as a foundational step toward a fully digitized campus for the University of Swabi. By abstracting away manual administrative burdens, it will allow faculty to focus entirely on education while providing students with a seamless, modern academic experience.')

doc.save(r'd:\yp\FYP_Proposal.docx')
print('Generated successfully!')
