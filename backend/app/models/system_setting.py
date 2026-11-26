"""System Settings Model for Application-Wide Configurations"""

from sqlalchemy import Column, Integer, String, DateTime
from datetime import datetime
from app.database import Base


class SystemSetting(Base):
    """Key-value system configuration model"""
    __tablename__ = "system_settings"
    
    id = Column(Integer, primary_key=True, index=True)
    key = Column(String(100), unique=True, index=True, nullable=False)
    value = Column(String(255), nullable=False)
    description = Column(String(255), nullable=True)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    
    def __repr__(self):
        return f"<SystemSetting {self.key}={self.value}>"
