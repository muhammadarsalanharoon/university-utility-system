"""Demo data seeder for University Utility System"""

import sys
import os
from datetime import datetime, timedelta

from app.database import SessionLocal
from app.models.user import User, UserRole
from app.models.academic import Department, Batch, Section, Timetable
from app.models.subject import Subject
from app.models.enrollment import Enrollment
from app.models.equipment import Equipment, EquipmentCondition
from app.models.resource import Resource, ResourceType
from app.models.system_setting import SystemSetting
from app.core.security import get_password_hash


def seed_database():
    """Seed the database with complete demo data"""
    db = SessionLocal()
    print("Seeding database with demo data...")

    try:
        # 1. System Settings
        threshold_setting = db.query(SystemSetting).filter(SystemSetting.key == "attendance_threshold").first()
        if not threshold_setting:
            threshold_setting = SystemSetting(
                key="attendance_threshold",
                value="75.0",
                description="Default minimum attendance threshold percentage for student warnings"
            )
            db.add(threshold_setting)
            print("  Created default attendance threshold (75%)")

        # 2. Departments
        dept_cs = db.query(Department).filter(Department.name == "Computer Science").first()
        if not dept_cs:
            dept_cs = Department(
                name="Computer Science",
                code="CS"
            )
            db.add(dept_cs)
            db.flush()
            print("  Created Department: Computer Science")

        dept_ee = db.query(Department).filter(Department.name == "Electrical Engineering").first()
        if not dept_ee:
            dept_ee = Department(
                name="Electrical Engineering",
                code="EE"
            )
            db.add(dept_ee)
            db.flush()

        # 3. Batches
        batch_2023 = db.query(Batch).filter(Batch.name == "BSCS 2023-2027").first()
        if not batch_2023:
            batch_2023 = Batch(
                name="BSCS 2023-2027",
                description="Computer Science Batch 2023-2027"
            )
            db.add(batch_2023)
            db.flush()
            print("  Created Batch: BSCS 2023-2027")

        # 4. Sections
        section_a = db.query(Section).filter(Section.name == "Section A", Section.batch_id == batch_2023.id).first()
        if not section_a:
            section_a = Section(
                name="Section A",
                batch_id=batch_2023.id
            )
            db.add(section_a)
            db.flush()

        section_b = db.query(Section).filter(Section.name == "Section B", Section.batch_id == batch_2023.id).first()
        if not section_b:
            section_b = Section(
                name="Section B",
                batch_id=batch_2023.id
            )
            db.add(section_b)
            db.flush()
        print("  Created Sections: Section A & Section B")

        # 5. Subjects
        subject_dsa = db.query(Subject).filter(Subject.code == "CS-201").first()
        if not subject_dsa:
            subject_dsa = Subject(
                name="Data Structures & Algorithms",
                code="CS-201",
                semester=3,
                department_id=dept_cs.id
            )
            db.add(subject_dsa)
            db.flush()

        subject_db = db.query(Subject).filter(Subject.code == "CS-202").first()
        if not subject_db:
            subject_db = Subject(
                name="Database Management Systems",
                code="CS-202",
                semester=4,
                department_id=dept_cs.id
            )
            db.add(subject_db)
            db.flush()

        subject_os = db.query(Subject).filter(Subject.code == "CS-203").first()
        if not subject_os:
            subject_os = Subject(
                name="Operating Systems",
                code="CS-203",
                semester=4,
                department_id=dept_cs.id
            )
            db.add(subject_os)
            db.flush()
        print("  Created Subjects: CS-201, CS-202, CS-203")

        # 6. Admin User (1 Admin)
        admin = db.query(User).filter(User.email == "admin@uoswabi.edu.pk").first()
        if not admin:
            admin = User(
                name="System Administrator",
                email="admin@uoswabi.edu.pk",
                password_hash=get_password_hash("admin123"),
                role=UserRole.SUPER_ADMIN,
                department_id=dept_cs.id,
                department_name="Computer Science",
                must_change_password=False,
                failed_login_attempts=0
            )
            db.add(admin)
            print("  Created Admin: admin@uoswabi.edu.pk (admin123)")

        # 7. Lecturers (2 Lecturers)
        lecturer_1 = db.query(User).filter(User.email == "tariq.khan@uoswabi.edu.pk").first()
        if not lecturer_1:
            lecturer_1 = User(
                name="Dr. Tariq Khan",
                email="tariq.khan@uoswabi.edu.pk",
                password_hash=get_password_hash("lecturer123"),
                role=UserRole.LECTURER,
                department_id=dept_cs.id,
                department_name="Computer Science",
                phone="+923001234567",
                must_change_password=False,
                failed_login_attempts=0
            )
            db.add(lecturer_1)
            print("  Created Lecturer 1: tariq.khan@uoswabi.edu.pk (lecturer123)")

        lecturer_2 = db.query(User).filter(User.email == "bilal.ahmed@uoswabi.edu.pk").first()
        if not lecturer_2:
            lecturer_2 = User(
                name="Engr. Bilal Ahmed",
                email="bilal.ahmed@uoswabi.edu.pk",
                password_hash=get_password_hash("lecturer123"),
                role=UserRole.LECTURER,
                department_id=dept_cs.id,
                department_name="Computer Science",
                phone="+923007654321",
                must_change_password=False,
                failed_login_attempts=0
            )
            db.add(lecturer_2)
            print("  Created Lecturer 2: bilal.ahmed@uoswabi.edu.pk (lecturer123)")

        # 8. Staff (1 Lab Technician, 1 Librarian)
        lab_tech = db.query(User).filter(User.email == "labtech@uoswabi.edu.pk").first()
        if not lab_tech:
            lab_tech = User(
                name="Zahid Iqbal",
                email="labtech@uoswabi.edu.pk",
                password_hash=get_password_hash("tech123"),
                role=UserRole.LAB_TECHNICIAN,
                department_id=dept_cs.id,
                department_name="Computer Science",
                phone="+923121112233",
                must_change_password=False,
                failed_login_attempts=0
            )
            db.add(lab_tech)
            print("  Created Lab Tech: labtech@uoswabi.edu.pk (tech123)")

        librarian = db.query(User).filter(User.email == "librarian@uoswabi.edu.pk").first()
        if not librarian:
            librarian = User(
                name="Fatima Noor",
                email="librarian@uoswabi.edu.pk",
                password_hash=get_password_hash("library123"),
                role=UserRole.LIBRARIAN,
                department_name="Central Library",
                phone="+923134445566",
                must_change_password=False,
                failed_login_attempts=0
            )
            db.add(librarian)
            print("  Created Librarian: librarian@uoswabi.edu.pk (library123)")

        # 9. 20 Students
        student_names = [
            "Muhammad Ali", "Usman Tariq", "Hamza Shah", "Ayesha Bibi",
            "Sana Malik", "Bilal Khan", "Zainab Ahmed", "Omar Farooq",
            "Fatima Zahra", "Hassan Raza", "Khadija Noor", "Mustafa Kamal",
            "Maryam Nawaz", "Saad Haroon", "Hira Qureshi", "Abdullah Jan",
            "Zain Ul Abideen", "Mahnoor Tariq", "Ibrahim Khalil", "Laiba Shah"
        ]

        created_students = 0
        for i, name in enumerate(student_names, start=1):
            roll_no = f"CS-2023-{i:03d}"
            email = f"cs.2023.{i:03d}@uoswabi.edu.pk"
            int_id = f"INT-CS23-{i:03d}"
            plain_passcode = f"{100000 + i}"
            assigned_sec = section_a.id if i <= 10 else section_b.id

            existing_stu = db.query(User).filter(User.email == email).first()
            if not existing_stu:
                stu = User(
                    name=name,
                    email=email,
                    password_hash=get_password_hash("Student@123"),
                    role=UserRole.STUDENT,
                    student_id=roll_no,
                    internal_id=int_id,
                    passcode_hash=get_password_hash(plain_passcode),
                    department_id=dept_cs.id,
                    department_name="Computer Science",
                    batch_id=batch_2023.id,
                    section_id=assigned_sec,
                    cnic=f"16201-12345{i:02d}-1",
                    phone=f"+9233300000{i:02d}",
                    must_change_password=False,
                    failed_login_attempts=0
                )
                db.add(stu)
                db.flush()

                # Enroll student in core subjects
                for sub in [subject_dsa, subject_db, subject_os]:
                    db.add(Enrollment(student_id=stu.id, subject_id=sub.id, academic_year="2025-2026"))
                created_students += 1

        print(f"  Created {created_students} Students (CS-2023-001 through CS-2023-020, password: Student@123)")

        # 10. Books (Library Resources)
        books_data = [
            {
                "name": "Clean Code: A Handbook of Agile Software Craftsmanship",
                "author": "Robert C. Martin",
                "isbn": "9780132350884",
                "quantity": 5,
                "location": "Shelf CS-01",
                "description": "Best practices for writing readable, maintainable and high quality code."
            },
            {
                "name": "Introduction to Algorithms (4th Edition)",
                "author": "Thomas H. Cormen, Charles E. Leiserson, Ronald L. Rivest",
                "isbn": "9780262046305",
                "quantity": 4,
                "location": "Shelf CS-02",
                "description": "Comprehensive textbook covering modern algorithms, complexity and proofs."
            },
            {
                "name": "Database System Concepts (7th Edition)",
                "author": "Abraham Silberschatz, Henry F. Korth, S. Sudarshan",
                "isbn": "9780078022159",
                "quantity": 6,
                "location": "Shelf CS-03",
                "description": "Core concepts in relational and NoSQL databases, concurrency, and SQL."
            },
            {
                "name": "Operating System Concepts (10th Edition)",
                "author": "Abraham Silberschatz, Peter B. Galvin, Greg Gagne",
                "isbn": "9781119456339",
                "quantity": 5,
                "location": "Shelf CS-04",
                "description": "Fundamental principles of computer operating systems and modern architectures."
            },
            {
                "name": "Computer Networking: A Top-Down Approach (8th Edition)",
                "author": "James F. Kurose, Keith W. Ross",
                "isbn": "9780136681557",
                "quantity": 4,
                "location": "Shelf CS-05",
                "description": "Layered network architecture, protocols, sockets, and internet systems."
            },
            {
                "name": "Artificial Intelligence: A Modern Approach (4th Edition)",
                "author": "Stuart Russell, Peter Norvig",
                "isbn": "9780134610993",
                "quantity": 3,
                "location": "Shelf CS-06",
                "description": "Definitive guide to intelligent agents, search, probabilistic reasoning and ML."
            }
        ]

        created_books = 0
        for b in books_data:
            existing_b = db.query(Resource).filter(Resource.isbn == b["isbn"]).first()
            if not existing_b:
                book = Resource(
                    name=b["name"],
                    type=ResourceType.BOOK,
                    author=b["author"],
                    isbn=b["isbn"],
                    quantity=b["quantity"],
                    available_qty=b["quantity"],
                    location=b["location"],
                    description=b["description"]
                )
                db.add(book)
                created_books += 1
        print(f"  Created {created_books} Library Books")

        # 11. Lab Equipment
        equipment_data = [
            {
                "name": "Digital Storage Oscilloscope 100MHz",
                "category": "Electronics",
                "quantity": 10,
                "condition": EquipmentCondition.EXCELLENT,
                "description": "Dual-channel digital oscilloscope with USB interface for waveform capture."
            },
            {
                "name": "Creality Ender-3 V2 3D Printer",
                "category": "Prototyping",
                "quantity": 3,
                "condition": EquipmentCondition.GOOD,
                "description": "FDM 3D printer with silent motherboard and tempered glass print bed."
            },
            {
                "name": "Epson Full HD Multimedia Projector 1080p",
                "category": "Multimedia",
                "quantity": 6,
                "condition": EquipmentCondition.EXCELLENT,
                "description": "High brightness 3LCD projector for classroom lectures and presentations."
            },
            {
                "name": "Raspberry Pi 4 Model B (8GB) Starter Kit",
                "category": "Embedded Systems",
                "quantity": 15,
                "condition": EquipmentCondition.EXCELLENT,
                "description": "Quad-core 64-bit ARM microcomputer with 32GB microSD and sensor modules."
            },
            {
                "name": "Keysight Truevolt Digital Multimeter",
                "category": "Electronics",
                "quantity": 8,
                "condition": EquipmentCondition.GOOD,
                "description": "Precision 6.5 digit digital multimeter for accurate DCV, DCI, and resistance."
            },
            {
                "name": "Meta Quest 2 VR Headset 256GB",
                "category": "Virtual Reality",
                "quantity": 4,
                "condition": EquipmentCondition.EXCELLENT,
                "description": "All-in-one virtual reality headset for immersive computing and 3D simulation."
            }
        ]

        created_equipment = 0
        for eq in equipment_data:
            existing_eq = db.query(Equipment).filter(Equipment.name == eq["name"]).first()
            if not existing_eq:
                item = Equipment(
                    name=eq["name"],
                    category=eq["category"],
                    quantity=eq["quantity"],
                    available_qty=eq["quantity"],
                    condition=eq["condition"],
                    description=eq["description"]
                )
                db.add(item)
                created_equipment += 1
        print(f"  Created {created_equipment} Lab Equipment items")

        db.commit()
        print("Database seeding completed successfully!")
    except Exception as e:
        db.rollback()
        print(f"Error during seeding: {e}")
        raise
    finally:
        db.close()


if __name__ == "__main__":
    seed_database()
