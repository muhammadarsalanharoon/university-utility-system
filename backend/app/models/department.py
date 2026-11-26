"""Department Model"""

from sqlalchemy import Column, Integer, String
from sqlalchemy.orm import relationship

from app.database import Base


class Department(Base):
    """Department model for university departments"""
    __tablename__ = "departments"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(255), unique=True, nullable=False, index=True)
    code = Column(String(20), unique=True, nullable=True, index=True)

    # Relationships
    users = relationship("User", back_populates="department_rel",
                         foreign_keys="User.department_id")
    subjects = relationship("Subject", back_populates="department")

    def __repr__(self):
        return f"<Department {self.code} - {self.name}>"
