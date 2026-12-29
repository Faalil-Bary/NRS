import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { getRecentSundays } from "../src/lib/dates";
import { GRADES, MEDIUMS } from "../src/lib/constants";

const prisma = new PrismaClient();

const FIRST_NAMES_BOYS = [
  "Ahamad", "Zaid", "Ibrahim", "Yusuf", "Umar", "Bilal", "Hamza", "Ismail",
  "Rayan", "Firas", "Nuh", "Ayyub", "Tariq", "Salman", "Hafiz", "Shakir",
  "Amaan", "Danish", "Farhan", "Imran", "Luqman", "Rishad", "Suhail", "Zaki",
];

const FIRST_NAMES_GIRLS = [
  "Aisha", "Fatima", "Maryam", "Zainab", "Khadija", "Hafsa", "Sumayya", "Amina",
  "Safiya", "Nadia", "Hana", "Ruqayya", "Inaya", "Laila", "Sana", "Fathima",
  "Aaliya", "Nusaiba", "Rahma", "Shifa", "Yusra", "Zoya", "Maimoona", "Noor",
];

const FAMILY_NAMES = [
  "Nizam", "Farook", "Rauff", "Cader", "Hameed", "Saeed", "Marikar", "Ismail",
  "Kaleel", "Lafir", "Miskin", "Nawaz", "Rasheed", "Shareef", "Thahir", "Wahab",
  "Zahir", "Ameen", "Buhari", "Fawzy", "Ghouse", "Hassan", "Jaleel", "Kamil",
];

const PARENT_PREFIXES = [
  "M.N.", "A.R.", "M.H.", "S.M.", "M.I.", "F.A.", "M.S.", "A.L.", "M.F.", "M.Z.",
];

const VILLAGES = [
  "Dadalla, Galle",
  "Dadalla West, Galle",
  "Mahamodara, Galle",
  "Wakwella Road, Galle",
  "China Garden, Galle",
  "Kaluwella, Galle",
  "Pettigalawatta, Galle",
  "Katugoda, Galle",
  "Gintota, Galle",
  "Magalle, Galle",
];

function deterministicRand(seed: number): number {
  const x = Math.sin(seed * 9301 + 49297) * 233280;
  return x - Math.floor(x);
}

async function main() {
  console.log("Seeding Nabaviyyah Religious School (Dadalla, Galle) database...");

  const adminHash = await bcrypt.hash("admin123", 10);
  const teacherHash = await bcrypt.hash("teacher123", 10);

  // 1. Admin account
  const admin = await prisma.user.upsert({
    where: { email: "admin@nrsdadalla.lk" },
    update: {
      name: "Moulavi M.H.M. Nizam (Principal)",
      phone: "0771000001",
      role: "ADMIN",
      active: true,
    },
    create: {
      name: "Moulavi M.H.M. Nizam (Principal)",
      email: "admin@nrsdadalla.lk",
      phone: "0771000001",
      passwordHash: adminHash,
      role: "ADMIN",
      active: true,
    },
  });

  // 2. Sample Teachers assigned across grades & mediums
  const teacherSpecs = [
    {
      name: "Usthadh A.R. Farook",
      email: "farook@nrsdadalla.lk",
      phone: "0772000001",
      assignments: [
        { grade: 1, medium: "ENGLISH" },
        { grade: 2, medium: "ENGLISH" },
        { grade: 3, medium: "ENGLISH" },
      ],
    },
    {
      name: "Usthadha Fathima Rauff",
      email: "fathima@nrsdadalla.lk",
      phone: "0772000002",
      assignments: [
        { grade: 4, medium: "ENGLISH" },
        { grade: 5, medium: "ENGLISH" },
      ],
    },
    {
      name: "Usthadh M.S. Kaleel",
      email: "kaleel@nrsdadalla.lk",
      phone: "0772000003",
      assignments: [
        { grade: 1, medium: "SINHALA" },
        { grade: 2, medium: "SINHALA" },
        { grade: 6, medium: "SINHALA" },
      ],
    },
    {
      name: "Usthadha Zainab Hameed",
      email: "zainab@nrsdadalla.lk",
      phone: "0772000004",
      assignments: [
        { grade: 1, medium: "TAMIL" },
        { grade: 2, medium: "TAMIL" },
        { grade: 7, medium: "TAMIL" },
      ],
    },
    {
      name: "Usthadh M.I. Marikar",
      email: "marikar@nrsdadalla.lk",
      phone: "0772000005",
      assignments: [
        { grade: 8, medium: "ENGLISH" },
        { grade: 9, medium: "ENGLISH" },
        { grade: 10, medium: "ENGLISH" },
        { grade: 11, medium: "ENGLISH" },
      ],
    },
  ];

  const teacherUsers = [];
  for (const spec of teacherSpecs) {
    const user = await prisma.user.upsert({
      where: { email: spec.email },
      update: {
        name: spec.name,
        phone: spec.phone,
        role: "TEACHER",
        active: true,
      },
      create: {
        name: spec.name,
        email: spec.email,
        phone: spec.phone,
        passwordHash: teacherHash,
        role: "TEACHER",
        active: true,
      },
    });
    teacherUsers.push(user);

    for (const a of spec.assignments) {
      await prisma.teacherAssignment.upsert({
        where: {
          userId_grade_medium: {
            userId: user.id,
            grade: a.grade,
            medium: a.medium,
          },
        },
        update: {},
        create: {
          userId: user.id,
          grade: a.grade,
          medium: a.medium,
        },
      });
    }
  }

  // 3. Seed ~132 students (4 per Grade 1-11 across all 3 mediums = 33 classes * 4)
  // Enough to demonstrate every grade & medium cleanly and run fast
  const existingStudentsCount = await prisma.student.count();
  if (existingStudentsCount === 0) {
    let counter = 1;
    const createdStudents: { id: string; grade: number; medium: string; idx: number }[] = [];

    for (const grade of GRADES) {
      for (const medium of MEDIUMS) {
        const studentsPerClass = 4;
        for (let s = 0; s < studentsPerClass; s++) {
          const isGirl = counter % 2 === 0;
          const firstList = isGirl ? FIRST_NAMES_GIRLS : FIRST_NAMES_BOYS;
          const firstName = firstList[(counter * 3 + grade) % firstList.length];
          const familyName = FAMILY_NAMES[(counter * 5 + s) % FAMILY_NAMES.length];
          const fullName = `${firstName} ${familyName}`;
          const admissionNo = `NRS-${String(counter).padStart(4, "0")}`;
          const isDemoSibling = counter === 1 || counter === 13;
          const parentPrefix = PARENT_PREFIXES[counter % PARENT_PREFIXES.length];
          const parentName = isDemoSibling ? "M.N. Nizam" : `${parentPrefix} ${familyName}`;
          const phoneSuffix = String(1000000 + ((counter * 7919) % 8999999)).slice(0, 7);
          const parentPhone = isDemoSibling ? "0771234567" : `077${phoneSuffix}`;

          // Approximate age based on grade (Grade 1 ~ 6 years old, Grade 11 ~ 16 years old)
          const birthYear = 2026 - (5 + grade);
          const birthMonth = String(((counter * 7) % 12) + 1).padStart(2, "0");
          const birthDay = String(((counter * 11) % 27) + 1).padStart(2, "0");
          const dateOfBirth = `${birthYear}-${birthMonth}-${birthDay}`;
          const address = VILLAGES[counter % VILLAGES.length];

          const student = await prisma.student.create({
            data: {
              admissionNo,
              fullName,
              grade,
              medium,
              parentName,
              parentPhone,
              dateOfBirth,
              address,
              active: true,
            },
          });

          createdStudents.push({ id: student.id, grade, medium, idx: counter });
          counter++;
        }
      }
    }

    // 4. Seed 6 recent Sundays of attendance (oldest to newest)
    // Leave the latest Sunday partially unmarked for 3 classes so the dashboard shows pending classes too!
    const recentSundays = getRecentSundays(6).reverse(); // oldest first
    const latestSunday = recentSundays[recentSundays.length - 1];

    const recordsToCreate: {
      studentId: string;
      sessionDate: string;
      status: string;
      grade: number;
      medium: string;
      markedById: string;
    }[] = [];

    for (const student of createdStudents) {
      // Make ~10 students have consecutive absences at the end so Absentee Alerts are immediately rich
      const forceConsecutiveAbsences =
        student.idx % 17 === 0 ? 4 : student.idx % 13 === 0 ? 3 : student.idx % 11 === 0 ? 2 : 0;

      recentSundays.forEach((sunday, sundayIdx) => {
        // Leave Grade 11 Tamil & Grade 10 Sinhala unmarked on the latest Sunday to demonstrate pending status
        if (
          sunday === latestSunday &&
          ((student.grade === 11 && student.medium === "TAMIL") ||
            (student.grade === 10 && student.medium === "SINHALA"))
        ) {
          return;
        }

        const fromEnd = recentSundays.length - 1 - sundayIdx;
        let status = "PRESENT";
        if (forceConsecutiveAbsences > 0 && fromEnd < forceConsecutiveAbsences) {
          status = "ABSENT";
        } else {
          const r = deterministicRand(student.idx * 31 + sundayIdx * 17);
          status = r < 0.86 ? "PRESENT" : "ABSENT";
        }

        recordsToCreate.push({
          studentId: student.id,
          sessionDate: sunday,
          status,
          grade: student.grade,
          medium: student.medium,
          markedById: admin.id,
        });
      });
    }

    await prisma.attendanceRecord.createMany({
      data: recordsToCreate,
    });

    console.log(
      `Seeded ${createdStudents.length} students across 33 classes (Grades 1–11 × 3 mediums) and ${recordsToCreate.length} attendance records across ${recentSundays.length} Sundays.`
    );
  } else {
    console.log(`Database already has ${existingStudentsCount} students. Skipping student seed.`);
  }

  // Ensure demo parent family (2 siblings) exists for testing /parent
  await prisma.student.updateMany({
    where: { admissionNo: { in: ["NRS-0001", "NRS-0013"] } },
    data: { parentName: "M.N. Nizam", parentPhone: "0771234567" },
  });

  console.log("Seed complete!");
  console.log("Demo Admin Login:   admin@nrsdadalla.lk (or 0771000001) / admin123");
  console.log("Demo Teacher Login: farook@nrsdadalla.lk (or 0772000001) / teacher123");
  console.log("Demo Parent Portal: /parent -> Phone: 0771234567 + Admission No: NRS-0001");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
