from pydantic import BaseModel
from typing import List, Optional
from datetime import datetime


# === Department Schemas ===

class DepartmentBase(BaseModel):
    name: str
    code: Optional[str] = None

class DepartmentCreate(DepartmentBase):
    pass

class DepartmentResponse(DepartmentBase):
    id: int
    
    class Config:
        from_attributes = True


# === Timetable Schemas ===

class TimetableBase(BaseModel):
    title: str

class TimetableCreate(TimetableBase):
    section_id: int

class TimetableResponse(TimetableBase):
    id: int
    file_path: str
    section_id: int
    created_at: datetime
    
    class Config:
        from_attributes = True


# === Section Schemas ===

class SectionBase(BaseModel):
    name: str

class SectionCreate(SectionBase):
    batch_id: int

class SectionResponse(SectionBase):
    id: int
    batch_id: int
    timetables: List[TimetableResponse] = []
    
    class Config:
        from_attributes = True


# === Batch Schemas ===

class BatchBase(BaseModel):
    name: str
    description: Optional[str] = None

class BatchCreate(BatchBase):
    pass

class BatchResponse(BatchBase):
    id: int
    sections: List[SectionResponse] = []
    
    class Config:
        from_attributes = True


# === Subject Schemas ===

class SubjectBase(BaseModel):
    name: str
    code: str
    semester: int
    department_id: int
    lecturer_id: Optional[int] = None

class SubjectCreate(SubjectBase):
    pass

class SubjectResponse(SubjectBase):
    id: int
    
    class Config:
        from_attributes = True
