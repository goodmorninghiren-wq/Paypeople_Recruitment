// paypeople recruitment — Public Versioned API DTO Serializers
// Never exposes internal Prisma fields, encrypted secrets, or storage paths directly.

export function serializeCandidate(c: Record<string, unknown>) {
  return {
    id: c.id,
    candidateCode: c.candidateCode,
    name: c.name,
    email: c.email,
    phone: c.phone,
    location: c.location,
    currentOrg: c.currentOrg,
    currentDesignation: c.currentDesignation,
    totalExperience: c.totalExperience || c.experience,
    relevantExperience: c.relevantExperience,
    noticePeriod: c.noticePeriod,
    education: c.education,
    university: c.university,
    graduationYear: c.graduationYear,
    skills: typeof c.skills === "string" ? c.skills.split(",").map((s) => s.trim()).filter(Boolean) : [],
    certifications: c.certifications,
    source: c.source,
    tags: typeof c.tags === "string" ? c.tags.split(",").map((s) => s.trim()).filter(Boolean) : [],
    hasResume: Boolean(c.resume),
    resumeName: c.resumeName,
    notes: c.notes,
    appliedAt: c.appliedAt,
    updatedAt: c.updatedAt,
  };
}

export function serializeJob(j: Record<string, unknown>) {
  return {
    id: j.id,
    jobCode: j.jobCode,
    title: j.title,
    department: j.department,
    designation: j.designation,
    vacancies: j.vacancies,
    employmentType: j.employmentType,
    location: j.location,
    workMode: j.workMode,
    qualification: j.qualification,
    experience: j.experience,
    skills: typeof j.skills === "string" ? j.skills.split(",").map((s) => s.trim()).filter(Boolean) : [],
    description: j.description,
    salaryRange: j.salary,
    hiringManager: j.hiringManager,
    openingDate: j.openingDate,
    closingDate: j.closingDate,
    priority: j.priority,
    approvalStatus: j.approvalStatus,
    status: j.status,
    updatedAt: j.updatedAt,
  };
}

export function serializeApplication(a: Record<string, unknown>) {
  const cand = a.candidate as Record<string, unknown> | undefined;
  const job = a.job as Record<string, unknown> | undefined;
  return {
    id: a.id,
    candidateId: a.candidateId,
    jobId: a.jobId,
    stage: a.stage,
    status: a.status,
    source: a.source,
    recruiterRemarks: a.recruiterRemarks,
    appliedAt: a.appliedAt,
    updatedAt: a.updatedAt,
    ...(cand ? { candidate: { id: cand.id, name: cand.name, email: cand.email } } : {}),
    ...(job ? { job: { id: job.id, jobCode: job.jobCode, title: job.title, department: job.department } } : {}),
  };
}

export function serializeInterview(i: Record<string, unknown>) {
  return {
    id: i.id,
    applicationId: i.applicationId,
    roundName: i.roundName,
    interviewType: i.interviewType,
    interviewer: i.interviewer,
    interviewerEmail: i.interviewerEmail,
    date: i.date,
    time: i.time,
    durationMinutes: i.durationMinutes,
    location: i.location,
    meetingLink: i.meetingLink,
    status: i.status,
    googleCalendarSynced: i.googleCalendarSynced,
    updatedAt: i.updatedAt,
  };
}

export function serializeOffer(o: Record<string, unknown>, includeCompensation = false) {
  return {
    id: o.id,
    applicationId: o.applicationId,
    candidateId: o.candidateId,
    jobId: o.jobId,
    version: o.version,
    designation: o.designation,
    offeredCompensation: includeCompensation ? o.offeredCompensation : "Restricted",
    currency: o.currency,
    joiningDate: o.joiningDate,
    reportingManager: o.reportingManager,
    status: o.status,
    approvedBy: o.approvedBy,
    expiresAt: o.expiresAt,
    updatedAt: o.updatedAt,
  };
}

export function serializeJoining(j: Record<string, unknown>) {
  return {
    id: j.id,
    applicationId: j.applicationId,
    candidateId: j.candidateId,
    jobId: j.jobId,
    confirmedJoiningDate: j.confirmedJoiningDate,
    offeredDesignation: j.offeredDesignation,
    department: j.department,
    location: j.location,
    reportingManager: j.reportingManager,
    signedOfferReceived: j.signedOfferReceived,
    status: j.status,
    updatedAt: j.updatedAt,
  };
}
