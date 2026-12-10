import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const outputDirectory = join(dirname(fileURLToPath(import.meta.url)), 'resumes');
const resumes = [
  ['student1', ['Aarav Mehta', 'Email: student1@example.test', 'Phone: +91-90000-00001', 'Department: CSE', 'Degree: B.Tech Computer Science', 'CGPA: 8.7', 'Skills: JavaScript, React, Node.js', 'Project: Campus event portal']],
  ['student2', ['Ananya Rao', 'Email: student2@example.test', 'Phone: +91-90000-00002', 'Department: IT', 'Degree: B.Tech Information Technology', 'CGPA: 8.1', 'Skills: Java, SQL, Docker', 'Project: Inventory tracker']],
  ['student3', ['Ishaan Kapoor', 'Email: student3@example.test', 'Phone: +91-90000-00003', 'Department: ECE', 'Degree: B.Tech Electronics', 'CGPA: 7.4', 'Skills: C++, Python, Embedded C', 'Project: Sensor monitoring system']],
  ['student4', ['Diya Nair', 'Email: student4@example.test', 'Phone: +91-90000-00004', 'Department: EEE', 'Degree: B.Tech Electrical Engineering', 'CGPA: 9.1', 'Skills: Python, TensorFlow, SQL', 'Project: Energy demand predictor']],
  ['student7', ['Arjun Reddy', 'Email: student7@example.test', 'Phone: +91-90000-00007', 'Department: ECE', 'Degree: B.Tech Electronics', 'CGPA: 7.0', 'Skills: C, C++, Linux', 'Project: Embedded device dashboard']],
];

function escapePdfText(value) {
  return value.replace(/[\\()]/g, '\\$&').replace(/[^\x20-\x7e]/g, '');
}

function makePdf(lines) {
  const text = lines
    .map((line, index) => `${index === 0 ? '' : '0 -18 Td '}(${escapePdfText(line)}) Tj`)
    .join('\n');
  const stream = `BT\n/F1 12 Tf\n50 750 Td\n${text}\nET\n`;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}endstream`,
  ];
  let document = '%PDF-1.4\n';
  const offsets = [0];
  for (const [index, object] of objects.entries()) {
    offsets.push(Buffer.byteLength(document));
    document += `${index + 1} 0 obj\n${object}\nendobj\n`;
  }
  const xrefOffset = Buffer.byteLength(document);
  document += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets.slice(1)) {
    document += `${String(offset).padStart(10, '0')} 00000 n \n`;
  }
  document += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(document, 'ascii');
}

await mkdir(outputDirectory, { recursive: true });
for (const [filename, lines] of resumes) {
  await writeFile(join(outputDirectory, `${filename}.pdf`), makePdf(lines));
}
console.log(`Generated ${resumes.length} synthetic resumes in ${outputDirectory}`);
