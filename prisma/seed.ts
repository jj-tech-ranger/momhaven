import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";
import {
  PrismaClient,
  StaffLoginStatus,
  UserRole,
} from "../src/generated/prisma/client";

if (process.env.SYNTHETIC_MODE !== "true") {
  throw new Error(
    "Refusing to run prisma/seed.ts because SYNTHETIC_MODE is not set to \"true\".",
  );
}

const connectionString = process.env.DIRECT_URL ?? process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DIRECT_URL or DATABASE_URL must be set to run prisma/seed.ts.");
}

interface SeedStaffSpec {
  readonly email: string;
  readonly fullName: string;
  readonly isDesignatedVerifier: boolean;
}

interface SeedClinicSpec {
  readonly name: string;
  readonly kmhfrCode: string;
  readonly locationSummary: string;
  readonly accountHolderEmail: string;
  readonly staff: ReadonlyArray<SeedStaffSpec>;
}

const DEMO_CLINIC_PASSWORD = "DemoClinic2026!";
const BCRYPT_ROUNDS = 12;

const SEED_CLINICS: ReadonlyArray<SeedClinicSpec> = [
  {
    name: "Kibera Community Health Centre (Synthetic)",
    kmhfrCode: "SYN-10001",
    locationSummary: "Nairobi - Kibera (Synthetic)",
    accountHolderEmail: "admin.kibera@demo.momhaven.test",
    staff: [
      {
        email: "nurse.amina@demo.momhaven.test",
        fullName: "Amina Ochieng",
        isDesignatedVerifier: true,
      },
      {
        email: "clinician.david@demo.momhaven.test",
        fullName: "David Kamau",
        isDesignatedVerifier: false,
      },
    ],
  },
  {
    name: "Kisumu West MCH Clinic (Synthetic)",
    kmhfrCode: "SYN-10002",
    locationSummary: "Kisumu - West (Synthetic)",
    accountHolderEmail: "admin.kisumu@demo.momhaven.test",
    staff: [
      {
        email: "nurse.grace@demo.momhaven.test",
        fullName: "Grace Wanjiku",
        isDesignatedVerifier: true,
      },
      {
        email: "clinician.peter@demo.momhaven.test",
        fullName: "Peter Otieno",
        isDesignatedVerifier: false,
      },
    ],
  },
];

async function main(): Promise<void> {
  const adapter = new PrismaPg({ connectionString });
  const prisma = new PrismaClient({ adapter });

  try {
    const passwordHash = await bcrypt.hash(DEMO_CLINIC_PASSWORD, BCRYPT_ROUNDS);
    const verifiedAt = new Date();
    const summaryLines: string[] = [];

    for (const clinicSpec of SEED_CLINICS) {
      const accountHolder = await prisma.userAccount.upsert({
        where: { email: clinicSpec.accountHolderEmail },
        create: {
          email: clinicSpec.accountHolderEmail,
          passwordHash,
          role: UserRole.CLINIC_ACCOUNT_HOLDER,
          emailVerifiedAt: verifiedAt,
          isActive: true,
        },
        update: {
          passwordHash,
          role: UserRole.CLINIC_ACCOUNT_HOLDER,
          emailVerifiedAt: verifiedAt,
          isActive: true,
        },
      });

      const clinic = await prisma.clinicFacility.upsert({
        where: { accountHolderUserId: accountHolder.id },
        create: {
          accountHolderUserId: accountHolder.id,
          name: clinicSpec.name,
          kmhfrCode: clinicSpec.kmhfrCode,
          locationSummary: clinicSpec.locationSummary,
          isSeeded: true,
        },
        update: {
          name: clinicSpec.name,
          kmhfrCode: clinicSpec.kmhfrCode,
          locationSummary: clinicSpec.locationSummary,
          isSeeded: true,
        },
      });

      const seededStaffEmails: string[] = [];

      for (const staffSpec of clinicSpec.staff) {
        const staffUser = await prisma.userAccount.upsert({
          where: { email: staffSpec.email },
          create: {
            email: staffSpec.email,
            passwordHash,
            role: UserRole.HEALTHCARE_WORKER,
            emailVerifiedAt: verifiedAt,
            isActive: true,
          },
          update: {
            passwordHash,
            role: UserRole.HEALTHCARE_WORKER,
            emailVerifiedAt: verifiedAt,
            isActive: true,
          },
        });

        const existingStaff = await prisma.clinicStaffIdentity.findUnique({
          where: { userId: staffUser.id },
        });

        if (!existingStaff) {
          await prisma.$transaction(async (tx) => {
            const createdStaff = await tx.clinicStaffIdentity.create({
              data: {
                userId: staffUser.id,
                clinicId: clinic.id,
                fullName: staffSpec.fullName,
                isDesignatedVerifier: staffSpec.isDesignatedVerifier,
                isActive: true,
              },
            });

            await tx.staffLoginStatusHistory.create({
              data: {
                staffId: createdStaff.id,
                changedByUserId: accountHolder.id,
                status: StaffLoginStatus.ACTIVE,
              },
            });
          });
        } else {
          await prisma.clinicStaffIdentity.update({
            where: { id: existingStaff.id },
            data: {
              clinicId: clinic.id,
              fullName: staffSpec.fullName,
              isDesignatedVerifier: staffSpec.isDesignatedVerifier,
              isActive: true,
              removedAt: null,
            },
          });
        }

        seededStaffEmails.push(staffSpec.email);
      }

      summaryLines.push(
        `- ${clinic.name} (${clinic.kmhfrCode ?? "N/A"}): account holder=${clinicSpec.accountHolderEmail}; staff=${seededStaffEmails.join(", ")}`,
      );
    }

    console.log("Seeded synthetic MomHaven clinics and staff logins:");
    for (const line of summaryLines) {
      console.log(line);
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error("Failed to seed MomHaven database:", error);
  process.exitCode = 1;
});
