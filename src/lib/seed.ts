// OpenRecruitOS SaaS — Multi-tenant Demo Data Seeder
// Creates two isolated organizations to demonstrate & verify tenant isolation,
// all 6 RBAC roles, 16 pipeline stages, interviews, feedback, offers, joining formalities,
// recruitment documents, notifications, and EMS integration settings.

import bcrypt from "bcryptjs";
import { db } from "./db";
import { bootstrapOrganizationDefaults } from "./tenant";

const daysAgo = (n: number) => new Date(Date.now() - n * 24 * 60 * 60 * 1000);
const dateOffset = (n: number) => {
  const d = new Date(Date.now() + n * 24 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 10);
};

export type SeedResult = { seeded: boolean; reason?: string };

export async function seedDemoData(log: (msg: string) => void = console.log): Promise<SeedResult> {
  const orgCount = await db.organization.count();
  if (orgCount > 0) {
    return { seeded: false, reason: `database already has ${orgCount} organization(s)` };
  }

  log("Seeding OpenRecruitOS Multi-Tenant SaaS demo data...");
  const pass = await bcrypt.hash("admin123", 10);

  // ---------------- Tenant 1: Attitude360 ----------------
  const org1 = await db.organization.create({
    data: {
      name: "Attitude360",
      slug: "attitude360",
      primaryColor: "#06a2f5",
      website: "https://attitude360.in",
      industry: "Technology & Recruitment SaaS",
      timezone: "Asia/Kolkata",
      description: "Building modern, scalable recruitment and talent products.",
    },
  });
  await bootstrapOrganizationDefaults(org1.id, org1.name);

  const admin = await db.user.create({
    data: {
      organizationId: org1.id,
      name: "Hiren Admin",
      email: "admin@attitude360.com",
      password: pass,
      role: "ORG_ADMIN",
      department: "Leadership",
    },
  });
  const hrAdmin = await db.user.create({
    data: {
      organizationId: org1.id,
      name: "Kavita Deshmukh",
      email: "hr@attitude360.com",
      password: pass,
      role: "HR_ADMIN",
      department: "People & Hiring",
    },
  });
  const manager = await db.user.create({
    data: {
      organizationId: org1.id,
      name: "Raghav Kapoor",
      email: "manager@attitude360.com",
      password: pass,
      role: "RECRUITMENT_MANAGER",
      department: "Talent Acquisition",
    },
  });
  const recruiter1 = await db.user.create({
    data: {
      organizationId: org1.id,
      name: "Priya Menon",
      email: "recruiter@attitude360.com",
      password: pass,
      role: "RECRUITER",
      department: "Talent Acquisition",
    },
  });
  const interviewer1 = await db.user.create({
    data: {
      organizationId: org1.id,
      name: "Deepak Rao",
      email: "interviewer@attitude360.com",
      password: pass,
      role: "INTERVIEWER",
      department: "Engineering",
    },
  });
  log("✓ Attitude360 org + 5 role-based users created (password: admin123)");

  // Jobs (CA Firm Requisitions)
  const jobSpecs = [
    {
      jobCode: "CA-2026-001",
      title: "Statutory Audit Manager",
      department: "Audit & Assurance",
      designation: "Audit Manager (CA)",
      vacancies: 2,
      employmentType: "Full-time",
      location: "Ahmedabad, Gujarat",
      workMode: "Onsite",
      qualification: "Qualified Chartered Accountant (ICAI)",
      experience: "4-6 years",
      skills: "Statutory Audit, Ind AS, CARO 2020, Tax Audit, Form 3CD, Tally Prime",
      description: "Lead statutory & tax audit engagements for manufacturing and corporate clients. Review working papers, ensure Ind AS / SA compliance, and mentor article assistants.",
      salary: "₹12,00,000 - ₹18,00,000",
      hiringManager: "CA Rajesh Desai (Partner)",
      assignedRecruiterId: recruiter1.id,
      openingDate: dateOffset(-30),
      closingDate: dateOffset(30),
      priority: "High",
      approvalStatus: "Approved",
      status: "Open",
      recruitmentCost: 35000,
    },
    {
      jobCode: "CA-2026-002",
      title: "GST & Indirect Tax Senior Associate",
      department: "Indirect Tax (GST)",
      designation: "Senior Tax Associate",
      vacancies: 2,
      employmentType: "Full-time",
      location: "Mumbai, Maharashtra",
      workMode: "Hybrid",
      qualification: "CA Inter / Qualified CA / M.Com",
      experience: "3-5 years",
      skills: "GST Returns, GSTR-9, GSTR-9C, E-Invoicing, ITC Reconciliation, Notice Drafting",
      description: "Handle monthly/annual GST compliance, GSTR-9/9C reconciliation, departmental audit queries, and reply drafting for mid-size and enterprise clients.",
      salary: "₹7,50,000 - ₹11,50,000",
      hiringManager: "CA Snehal Shah (Partner)",
      assignedRecruiterId: recruiter1.id,
      openingDate: dateOffset(-26),
      closingDate: dateOffset(25),
      priority: "Urgent",
      approvalStatus: "Approved",
      status: "Open",
      recruitmentCost: 28000,
    },
    {
      jobCode: "CA-2026-003",
      title: "Direct Tax & TDS Consultant",
      department: "Direct Tax",
      designation: "Tax Consultant",
      vacancies: 1,
      employmentType: "Full-time",
      location: "Surat, Gujarat",
      workMode: "Onsite",
      qualification: "Qualified CA / CA Finalist",
      experience: "2-4 years",
      skills: "Income Tax, ITR-3/5/6, Tax Audit 3CD, TDS, TCS, Scrutiny Assessment, Winman",
      description: "Manage corporate & individual ITR filings, Tax Audit Form 3CD preparation, TDS/TCS quarterly returns, and faceless assessment submissions.",
      salary: "₹6,50,000 - ₹10,00,000",
      hiringManager: "CA Manoj Mehta (Partner)",
      assignedRecruiterId: manager.id,
      openingDate: dateOffset(-20),
      closingDate: dateOffset(35),
      priority: "Medium",
      approvalStatus: "Approved",
      status: "Open",
      recruitmentCost: 20000,
    },
    {
      jobCode: "CA-2026-004",
      title: "CA Article Assistant (Articleship)",
      department: "Articleship",
      designation: "Article Assistant",
      vacancies: 3,
      employmentType: "Internship",
      location: "Ahmedabad, Gujarat",
      workMode: "Onsite",
      qualification: "CA Intermediate (Both Groups Passed)",
      experience: "0-1 year",
      skills: "Statutory Audit, Tax Audit, Tally Prime, GST Returns, Advanced Excel",
      description: "2-year ICAI Articleship exposure across Statutory Audit, Internal Audit, Direct Tax, GST, and ROC filings under partner mentorship.",
      salary: "₹12,000 - ₹18,000 / month stipend",
      hiringManager: "CA Rajesh Desai (Partner)",
      assignedRecruiterId: recruiter1.id,
      openingDate: dateOffset(-40),
      closingDate: dateOffset(-5),
      priority: "Low",
      approvalStatus: "Approved",
      status: "Closed",
      recruitmentCost: 5000,
    },
    {
      jobCode: "CA-2026-005",
      title: "Senior Accountant & Finalisation Executive",
      department: "Accounting & Advisory",
      designation: "Senior Accountant",
      vacancies: 2,
      employmentType: "Full-time",
      location: "Vadodara, Gujarat",
      workMode: "Hybrid",
      qualification: "B.Com / M.Com / Semi-Qualified CA",
      experience: "3-6 years",
      skills: "Tally Prime, Zoho Books, Balance Sheet Finalisation, BRS, MIS Reporting, GST",
      description: "Own day-to-day bookkeeping supervision, bank reconciliations, monthly MIS packs, and year-end balance sheet finalisation for client portfolios.",
      salary: "₹4,50,000 - ₹7,20,000",
      hiringManager: "Kavita Deshmukh",
      assignedRecruiterId: hrAdmin.id,
      openingDate: dateOffset(-5),
      closingDate: dateOffset(45),
      priority: "Medium",
      approvalStatus: "Pending",
      status: "Pending Approval",
      recruitmentCost: 0,
    },
  ];

  const jobs: { id: string; title: string }[] = [];
  for (let i = 0; i < jobSpecs.length; i++) {
    jobs.push(await db.job.create({ data: { organizationId: org1.id, ...jobSpecs[i], createdAt: daysAgo(32 - i * 5) } }));
  }
  log(`✓ ${jobs.length} jobs created`);

  // Candidates (CA Firm Talent Pool)
  const candSpecs = [
    { name: "CA Aarav Shah", email: "aarav.shah@example.com", phone: "+91 98765 43210", location: "Ahmedabad", currentOrg: "Desai & Associates CA", currentDesignation: "Assistant Audit Manager", totalExperience: "5 years", relevantExperience: "4 years", salary: "₹11,50,000", expectedSalary: "₹15,00,000", noticePeriod: "30 days", education: "Chartered Accountant", university: "ICAI", graduationYear: "2020", skills: "Statutory Audit, Ind AS, CARO 2020, Tally Prime", source: "LinkedIn", tags: "ca,audit" },
    { name: "Diya Patel", email: "diya.patel@example.com", phone: "+91 98220 11223", location: "Mumbai", currentOrg: "Mehta Shah & Co.", currentDesignation: "GST Senior Associate", totalExperience: "4 years", relevantExperience: "4 years", salary: "₹8,00,000", expectedSalary: "₹10,50,000", noticePeriod: "30 days", education: "CA Inter (Both Groups)", university: "ICAI", graduationYear: "2021", skills: "GST Returns, GSTR-9, GSTR-9C, E-Invoicing", source: "Referral", tags: "gst,indirect-tax" },
    { name: "CA Rohan Mehta", email: "rohan.mehta@example.com", phone: "+91 99887 76655", location: "Surat", currentOrg: "Joshi Kulkarni LLP", currentDesignation: "Direct Tax Associate", totalExperience: "3 years", relevantExperience: "3 years", salary: "₹7,00,000", expectedSalary: "₹9,50,000", noticePeriod: "Immediate", education: "Chartered Accountant", university: "ICAI", graduationYear: "2022", skills: "Income Tax, Form 3CD, TDS, Winman, Scrutiny", source: "Naukri", tags: "direct-tax,ca" },
    { name: "Ananya Iyer", email: "ananya.iyer@example.com", phone: "+91 91234 56789", location: "Ahmedabad", currentOrg: "Fresh CA Inter", currentDesignation: "CA Finalist", totalExperience: "0 years", relevantExperience: "0 years", salary: "₹0", expectedSalary: "₹15,000/mo", noticePeriod: "Immediate", education: "CA Intermediate (Both Groups)", university: "ICAI", graduationYear: "2025", skills: "Tally Prime, Advanced Excel, Accounting, GST", source: "Career Portal", tags: "articleship" },
    { name: "Karan Thakkar", email: "karan.thakkar@example.com", phone: "+91 98711 22334", location: "Vadodara", currentOrg: "Patel & Vora CA", currentDesignation: "Senior Accountant", totalExperience: "5 years", relevantExperience: "5 years", salary: "₹5,20,000", expectedSalary: "₹6,80,000", noticePeriod: "30 days", education: "M.Com", university: "MS University Baroda", graduationYear: "2019", skills: "Tally Prime, Zoho Books, Balance Sheet Finalisation, BRS", source: "Agency", tags: "accounting" },
    { name: "CA Priya Nair", email: "priya.nair@example.com", phone: "+91 90909 80808", location: "Ahmedabad", currentOrg: "Rao & Iyer CA LLP", currentDesignation: "Audit Executive", totalExperience: "4.5 years", relevantExperience: "4 years", salary: "₹10,50,000", expectedSalary: "₹13,50,000", noticePeriod: "30 days", education: "Chartered Accountant", university: "ICAI", graduationYear: "2020", skills: "Statutory Audit, Internal Audit, Ind AS, Excel", source: "LinkedIn", tags: "audit,referral" },
    { name: "Vikram Parekh", email: "vikram.parekh@example.com", phone: "+91 93456 78901", location: "Mumbai", currentOrg: "Bhatt & Co. CA", currentDesignation: "Indirect Tax Executive", totalExperience: "4 years", relevantExperience: "3.5 years", salary: "₹7,80,000", expectedSalary: "₹10,20,000", noticePeriod: "30 days", education: "M.Com / CA Inter", university: "Mumbai University", graduationYear: "2020", skills: "GST, GSTR-9C, Notice Drafting, Tally Prime", source: "Referral", tags: "gst,joined" },
    { name: "Sneha Gupta", email: "sneha.gupta@example.com", phone: "+91 97654 32109", location: "Ahmedabad", currentOrg: "Kothari Advisory", currentDesignation: "Tax Assistant", totalExperience: "2 years", relevantExperience: "2 years", salary: "₹3,80,000", expectedSalary: "₹5,00,000", noticePeriod: "Immediate", education: "B.Com (Hons)", university: "Gujarat University", graduationYear: "2023", skills: "TDS, Income Tax, Tally Prime, CompuTax", source: "Career Portal", tags: "tax" },
    { name: "Arjun Desai", email: "arjun.desai@example.com", phone: "+91 96543 21098", location: "Rajkot", currentOrg: "Solanki CA Associates", currentDesignation: "Audit Assistant", totalExperience: "2.5 years", relevantExperience: "2 years", salary: "₹4,20,000", expectedSalary: "₹5,80,000", noticePeriod: "30 days", education: "CA Inter (Group 1 & 2)", university: "ICAI", graduationYear: "2022", skills: "Internal Audit, Tax Audit, Tally Prime, GST", source: "Email", tags: "audit" },
    { name: "Meera Krishnan", email: "meera.krishnan@example.com", phone: "+91 95432 10987", location: "Mumbai", currentOrg: "Soni & Associates", currentDesignation: "GST Consultant", totalExperience: "3.5 years", relevantExperience: "3 years", salary: "₹7,20,000", expectedSalary: "₹9,20,000", noticePeriod: "45 days", education: "M.Com", university: "Pune University", graduationYear: "2020", skills: "GST, E-Invoicing, ITC Reconciliation, Excel", source: "Naukri", tags: "gst" },
    { name: "CA Nikhil Joshi", email: "nikhil.joshi@example.com", phone: "+91 92109 87654", location: "Ahmedabad", currentOrg: "Agarwal & Co. CA", currentDesignation: "Tax Manager", totalExperience: "6 years", relevantExperience: "5.5 years", salary: "₹14,00,000", expectedSalary: "₹17,50,000", noticePeriod: "60 days", education: "Chartered Accountant, DISA", university: "ICAI", graduationYear: "2018", skills: "Direct Tax, Transfer Pricing, Form 3CD, Scrutiny, Litigation", source: "LinkedIn", tags: "direct-tax,senior" },
    { name: "Ishita Bose", email: "ishita.bose@example.com", phone: "+91 93210 98765", location: "Surat", currentOrg: "Shah Patel CA", currentDesignation: "Direct Tax Analyst", totalExperience: "3 years", relevantExperience: "3 years", salary: "₹6,20,000", expectedSalary: "₹8,00,000", noticePeriod: "30 days", education: "CA Finalist", university: "ICAI", graduationYear: "2022", skills: "Income Tax, TDS, ROC, MCA, Winman", source: "Career Portal", tags: "direct-tax" },
  ];

  const candidates: { id: string; source: string }[] = [];
  for (let i = 0; i < candSpecs.length; i++) {
    const c = candSpecs[i];
    candidates.push(
      await db.candidate.create({
        data: {
          organizationId: org1.id,
          candidateCode: `CND-${String(i + 1).padStart(4, "0")}`,
          ...c,
          experience: c.totalExperience,
          dateOfBirth: "1996-05-14",
          address: `${c.location}, India`,
          assignedRecruiterId: i % 2 === 0 ? recruiter1.id : manager.id,
          privacyConsent: true,
          consentAt: daysAgo(25 - i),
          appliedAt: daysAgo(25 - i),
          createdAt: daysAgo(25 - i),
        },
      })
    );
  }
  log(`✓ ${candidates.length} candidates created`);

  // Applications across 16 stages (including multi-position candidate: Vikram & Aarav)
  const plan: [number, number, string, string, number][] = [
    [7, 1, "Application Received", "Active", 2],
    [8, 0, "Resume Screening", "Active", 4],
    [9, 1, "Shortlisted", "Active", 5],
    [2, 0, "HR Interview", "Active", 6],
    [0, 0, "Technical Interview", "Active", 8],
    [5, 0, "Managerial Interview", "Active", 9],
    [3, 2, "Final Interview", "Active", 10],
    [1, 1, "Selected", "Selected", 12],
    [10, 1, "Offer Preparation", "Selected", 14],
    [4, 3, "Offer Released", "Offer Released", 16],
    [6, 1, "Joining Formalities", "Offer Accepted", 20],
    [11, 2, "Joined", "Joined", 24],
    [6, 0, "Rejected", "Rejected", 11],
    [8, 2, "On Hold", "On Hold", 7],
    [2, 1, "Withdrawn", "Withdrawn", 9],
  ];

  const apps: { id: string }[] = [];
  for (const [ci, ji, stage, status, ago] of plan) {
    const app = await db.application.create({
      data: {
        organizationId: org1.id,
        candidateId: candidates[ci].id,
        jobId: jobs[ji].id,
        stage,
        status,
        source: candidates[ci].source,
        appliedAt: daysAgo(ago),
        history: {
          create: [
            { previousStage: "", newStage: "Application Received", changedByName: "System", changedAt: daysAgo(ago) },
            ...(stage !== "Application Received"
              ? [{ previousStage: "Application Received", newStage: stage, changedById: recruiter1.id, changedByName: recruiter1.name, changedAt: daysAgo(Math.max(0, ago - 2)) }]
              : []),
          ],
        },
      },
    });
    apps.push(app);
    await db.candidateActivity.create({
      data: {
        organizationId: org1.id,
        candidateId: candidates[ci].id,
        applicationId: app.id,
        type: "stage_change",
        title: `Moved to ${stage}`,
        description: `Applied for ${jobs[ji].title}`,
        actorName: recruiter1.name,
        createdAt: daysAgo(Math.max(0, ago - 2)),
      },
    });
  }

  // Interviews
  const i1 = await db.interview.create({
    data: {
      organizationId: org1.id,
      applicationId: apps[4].id,
      roundName: "Technical Round 1",
      interviewType: "Technical",
      interviewerId: interviewer1.id,
      interviewer: interviewer1.name,
      interviewerEmail: interviewer1.email,
      date: dateOffset(1),
      time: "11:00",
      durationMinutes: 60,
      location: "Online",
      meetingLink: "",
      instructions: "Focus on Ind AS, CARO 2020, statutory audit working papers, and Tax Audit Form 3CD.",
      status: "Scheduled",
    },
  });
  const i2 = await db.interview.create({
    data: {
      organizationId: org1.id,
      applicationId: apps[5].id,
      roundName: "Managerial Round",
      interviewType: "Managerial",
      interviewerId: manager.id,
      interviewer: manager.name,
      interviewerEmail: manager.email,
      date: dateOffset(2),
      time: "15:00",
      durationMinutes: 45,
      location: "Online",
      status: "Scheduled",
    },
  });
  const i3 = await db.interview.create({
    data: {
      organizationId: org1.id,
      applicationId: apps[7].id,
      roundName: "Technical Evaluation",
      interviewType: "Technical",
      interviewerId: interviewer1.id,
      interviewer: interviewer1.name,
      interviewerEmail: interviewer1.email,
      date: dateOffset(-3),
      time: "14:00",
      durationMinutes: 60,
      status: "Completed",
      feedback: "Strong command over GSTR-9/9C reconciliations, ITC audits, and notice drafting.",
    },
  });

  await db.interviewFeedback.create({
    data: {
      organizationId: org1.id,
      interviewId: i3.id,
      interviewerId: interviewer1.id,
      interviewerName: interviewer1.name,
      technicalScore: 5,
      communicationScore: 4,
      problemSolvingScore: 5,
      experienceScore: 4,
      skillsScore: 5,
      overallRating: 4.6,
      strengths: "Excellent knowledge of GST litigation, GSTR-9C reconciliation, and client advisory.",
      weaknesses: "Limited hands-on experience with international transfer pricing.",
      comments: "Strong CA-firm fit — ready to proceed to offer discussion with Partner.",
      recommendation: "Strongly Recommended",
    },
  });

  // Offers
  await db.offer.create({
    data: {
      organizationId: org1.id,
      applicationId: apps[9].id,
      candidateId: candidates[4].id,
      jobId: jobs[3].id,
      version: 1,
      designation: "Article Assistant",
      offeredCompensation: "18,000/mo stipend",
      currency: "INR",
      joiningDate: dateOffset(14),
      reportingManager: "CA Rajesh Desai (Partner)",
      employmentTerms: "2-year ICAI Articleship registration required prior to joining.",
      status: "Released",
      approvedBy: manager.name,
      releasedAt: daysAgo(2),
      expiresAt: dateOffset(5),
      createdById: hrAdmin.id,
    },
  });
  await db.offer.create({
    data: {
      organizationId: org1.id,
      applicationId: apps[10].id,
      candidateId: candidates[6].id,
      jobId: jobs[1].id,
      version: 1,
      designation: "Senior GST Associate",
      offeredCompensation: "9,50,000",
      currency: "INR",
      joiningDate: dateOffset(7),
      reportingManager: "CA Snehal Shah (Partner)",
      employmentTerms: "Full-time employment subject to qualification & experience verification.",
      status: "Accepted",
      approvedBy: admin.name,
      releasedAt: daysAgo(8),
      respondedAt: daysAgo(5),
      expiresAt: dateOffset(-1),
      createdById: hrAdmin.id,
    },
  });
  await db.offer.create({
    data: {
      organizationId: org1.id,
      applicationId: apps[11].id,
      candidateId: candidates[11].id,
      jobId: jobs[2].id,
      version: 1,
      designation: "Direct Tax Consultant",
      offeredCompensation: "8,50,000",
      currency: "INR",
      joiningDate: dateOffset(-2),
      reportingManager: "CA Manoj Mehta (Partner)",
      employmentTerms: "Standard full-time offer.",
      status: "Accepted",
      approvedBy: admin.name,
      releasedAt: daysAgo(18),
      respondedAt: daysAgo(14),
      createdById: hrAdmin.id,
    },
  });

  // Joining Records
  await db.joiningRecord.create({
    data: {
      organizationId: org1.id,
      applicationId: apps[10].id,
      candidateId: candidates[6].id,
      jobId: jobs[1].id,
      confirmedJoiningDate: dateOffset(7),
      offeredDesignation: "Senior GST Associate",
      department: "Indirect Tax (GST)",
      location: "Mumbai, Maharashtra",
      reportingManager: "CA Snehal Shah (Partner)",
      signedOfferReceived: true,
      status: "Joining Confirmed",
      checklistJson: JSON.stringify([
        { label: "Signed offer acceptance received", completed: true, required: true },
        { label: "Identity proof verified", completed: true, required: true },
        { label: "Educational certificates verified", completed: true, required: true },
        { label: "Experience / relieving letters collected", completed: false, required: false },
        { label: "Joining date confirmed with hiring manager", completed: true, required: true },
        { label: "Reporting manager & location assigned", completed: true, required: true },
      ]),
      hrRemarks: "All mandatory verification complete. Ready for EMS transfer on joining date.",
    },
  });
  await db.joiningRecord.create({
    data: {
      organizationId: org1.id,
      applicationId: apps[11].id,
      candidateId: candidates[11].id,
      jobId: jobs[2].id,
      confirmedJoiningDate: dateOffset(-2),
      offeredDesignation: "Direct Tax Consultant",
      department: "Direct Tax",
      location: "Surat, Gujarat",
      reportingManager: "CA Manoj Mehta (Partner)",
      signedOfferReceived: true,
      status: "Joined",
      checklistJson: JSON.stringify([
        { label: "Signed offer acceptance received", completed: true, required: true },
        { label: "Identity proof verified", completed: true, required: true },
        { label: "Educational certificates verified", completed: true, required: true },
        { label: "Experience / relieving letters collected", completed: true, required: false },
        { label: "Joining date confirmed with hiring manager", completed: true, required: true },
        { label: "Reporting manager & location assigned", completed: true, required: true },
      ]),
      recruiterRemarks: "Joined smoothly — ready to transfer to Employee Management System.",
    },
  });

  // Notifications
  await db.notification.createMany({
    data: [
      {
        organizationId: org1.id,
        eventType: "upcoming_interview",
        title: "Upcoming Technical Interview",
        message: `Aarav Sharma — Technical Round 1 scheduled on ${i1.date} at ${i1.time}.`,
        linkView: "interviews",
        linkId: i1.id,
      },
      {
        organizationId: org1.id,
        eventType: "joining_approaching",
        title: "Ready for EMS Transfer",
        message: "Ishita Bose has joined. Open her profile to transfer details to Employee Management or export Excel.",
        linkView: "candidate-detail",
        linkId: candidates[11].id,
      },
      {
        organizationId: org1.id,
        eventType: "pending_offer_approval",
        title: "Job Approval Pending",
        message: "Talent Acquisition Specialist (JOB-2026-005) is awaiting manager approval.",
        linkView: "jobs",
        linkId: jobs[4].id,
      },
      {
        organizationId: org1.id,
        eventType: "upcoming_interview",
        title: "Upcoming Managerial Interview",
        message: `Priya Nair — Managerial Round scheduled on ${i2.date} at ${i2.time}.`,
        linkView: "interviews",
        linkId: i2.id,
      },
    ],
  });

  // ---------------- Tenant 2: Vertex Labs (Isolation verification) ----------------
  const org2 = await db.organization.create({
    data: {
      name: "Vertex Labs",
      slug: "vertex-labs",
      primaryColor: "#0fe4a5",
      website: "https://vertexlabs.example",
      industry: "Cloud Infrastructure",
      timezone: "Asia/Kolkata",
      description: "Second isolated SaaS tenant to verify complete data separation.",
    },
  });
  await bootstrapOrganizationDefaults(org2.id, org2.name);
  await db.user.create({
    data: {
      organizationId: org2.id,
      name: "Meera Nair (Vertex)",
      email: "admin@vertexlabs.com",
      password: pass,
      role: "ORG_ADMIN",
      department: "People",
    },
  });
  const vJob = await db.job.create({
    data: {
      organizationId: org2.id,
      jobCode: "VTX-001",
      title: "Site Reliability Engineer",
      department: "Platform",
      designation: "SRE",
      vacancies: 2,
      location: "Remote",
      workMode: "Remote",
      skills: "Linux, Terraform, Kubernetes, Go",
      description: "Isolated Vertex Labs job opening — never visible to Attitude360.",
      status: "Open",
      approvalStatus: "Approved",
    },
  });
  const vCand = await db.candidate.create({
    data: {
      organizationId: org2.id,
      candidateCode: "VTX-C001",
      name: "Siddharth Rao",
      email: "siddharth@vertex-candidate.example",
      phone: "+91 90000 11111",
      location: "Bengaluru",
      skills: "Kubernetes, Terraform, AWS",
      source: "LinkedIn",
    },
  });
  await db.application.create({
    data: {
      organizationId: org2.id,
      candidateId: vCand.id,
      jobId: vJob.id,
      stage: "Shortlisted",
      status: "Active",
      source: "LinkedIn",
    },
  });

  log("\n✅ Multi-tenant seed complete!");
  log("   Tenant 1 (Attitude360): admin@attitude360.com / admin123 (ORG_ADMIN)");
  log("                           hr@attitude360.com / admin123 (HR_ADMIN)");
  log("                           manager@attitude360.com / admin123 (RECRUITMENT_MANAGER)");
  log("                           recruiter@attitude360.com / admin123 (RECRUITER)");
  log("                           interviewer@attitude360.com / admin123 (INTERVIEWER)");
  log("   Tenant 2 (Vertex Labs): admin@vertexlabs.com / admin123 (ORG_ADMIN)");
  return { seeded: true };
}
