import bcrypt from 'bcryptjs';

const roster = [
  ['STU-1001', 'Aarav Mehta', 'CSE', 8.7, 0, ['JavaScript', 'React', 'Node.js']],
  ['STU-1002', 'Ananya Rao', 'IT', 8.1, 0, ['Java', 'SQL', 'Docker']],
  ['STU-1003', 'Ishaan Kapoor', 'ECE', 7.4, 0, ['C++', 'Python', 'Embedded C']],
  ['STU-1004', 'Diya Nair', 'EEE', 9.1, 0, ['Python', 'TensorFlow', 'SQL']],
  ['STU-1005', 'Vivaan Shah', 'CSE', 6.8, 0, ['Java', 'Spring', 'PostgreSQL']],
  ['STU-1006', 'Meera Iyer', 'IT', 7.9, 1, ['React', 'TypeScript', 'Figma']],
  ['STU-1007', 'Arjun Reddy', 'ECE', 7.0, 0, ['C', 'C++', 'Linux']],
  ['STU-1008', 'Saanvi Gupta', 'CSE', 8.9, 0, ['Python', 'FastAPI', 'AWS']],
  ['STU-1009', 'Kabir Joshi', 'Mechanical', 7.8, 0, ['CAD', 'Python', 'MATLAB']],
  ['STU-1010', 'Aditi Menon', 'IT', 7.2, 0, ['JavaScript', 'Node.js', 'MongoDB']],
  ['STU-1011', 'Reyansh Patel', 'CSE', 7.6, 2, ['Java', 'Spring', 'Git']],
  ['STU-1012', 'Tara Bose', 'ECE', 8.3, 0, ['Python', 'IoT', 'C']],
  ['STU-1013', 'Krish Malhotra', 'CSE', 7.0, 0, ['Go', 'Docker', 'Kubernetes']],
  ['STU-1014', 'Anika Das', 'IT', 6.9, 0, ['React', 'CSS', 'JavaScript']],
  ['STU-1015', 'Dev Sethi', 'Civil', 8.0, 0, ['AutoCAD', 'Python', 'GIS']],
  ['STU-1016', 'Ira Kulkarni', 'ECE', 7.8, 0, ['Verilog', 'C++', 'Python']],
  ['STU-1017', 'Advik Chawla', 'CSE', 8.4, 0, ['TypeScript', 'React', 'GraphQL']],
  ['STU-1018', 'Myra Fernandes', 'IT', 7.3, 0, ['Java', 'SQL', 'Spring']],
  ['STU-1019', 'Atharv Bhat', 'ECE', 6.5, 1, ['C', 'MATLAB', 'PCB Design']],
  ['STU-1020', 'Zoya Khan', 'CSE', 9.0, 0, ['Python', 'PyTorch', 'FastAPI']],
];

export async function makeDemoSeed() {
  const demoPasswordHash = await bcrypt.hash('DemoPass2026!', 10);
  const createdAt = new Date().toISOString();
  const users = [
    { id: 'demo-admin', name: 'Demo Admin', email: 'admin@placemate.test', passwordHash: demoPasswordHash, role: 'ADMIN', createdAt, updatedAt: createdAt },
    { id: 'demo-coordinator', name: 'Demo Coordinator', email: 'coordinator@placemate.test', passwordHash: demoPasswordHash, role: 'COORDINATOR', createdAt, updatedAt: createdAt },
  ];
  const students = roster.map(([studentId, name, department, cgpa, activeBacklogs, skills], index) => ({
    id: `demo-student-${index + 1}`,
    studentId,
    name,
    email: `student${index + 1}@example.test`,
    phone: `+91-90000-${String(index + 1).padStart(5, '0')}`,
    department,
    degree: 'B.Tech',
    cgpa,
    activeBacklogs,
    skills,
    projects: [`${skills[0]} campus project`],
    certifications: index % 3 === 0 ? ['Foundations of Software Development'] : [],
    experience: [],
    resumePath: null,
    createdAt,
    updatedAt: createdAt,
  }));
  const drive = {
    id: 'demo-drive-abc',
    company: 'ABC Technologies',
    role: 'Software Developer',
    minimumCgpa: 7,
    maximumActiveBacklogs: 0,
    allowedDepartments: ['CSE', 'IT', 'ECE'],
    skillsRequired: ['JavaScript', 'Java', 'Python', 'SQL'],
    applicationDeadline: new Date(Date.now() + 14 * 86400000).toISOString(),
    status: 'OPEN',
    createdAt,
    updatedAt: createdAt,
  };
  const applications = students.map((student, index) => ({
    id: `demo-application-${index + 1}`,
    studentId: student.id,
    driveId: drive.id,
    status: 'PENDING',
    eligibilityReasons: [],
    source: 'synthetic-demo-data',
    createdAt,
    updatedAt: createdAt,
  }));

  return {
    users,
    students,
    drives: [drive],
    applications,
    tasks: [],
    logs: [],
    approvals: [],
    emails: [],
    emailTemplates: [
      {
        id: 'demo-template-shortlist',
        name: 'Shortlist update',
        subject: 'Placement shortlist update — {{company}}',
        message: 'Hello {{name}}, your application for {{role}} at {{company}} has been approved for the placement shortlist by your placement coordinator.',
        createdBy: 'demo-admin',
        createdAt,
        updatedAt: createdAt,
      },
    ],
    audit: [],
  };
}
