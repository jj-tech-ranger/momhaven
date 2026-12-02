import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";
import {
  PrismaClient,
  StaffLoginStatus,
  UserRole,
} from "../src/generated/prisma/client";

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

const INITIAL_CLINIC_PASSWORD =
  process.env.SEED_CLINIC_PASSWORD?.trim() || "MomHavenClinic2026!";
const BCRYPT_ROUNDS = 12;

const SEED_CLINICS: ReadonlyArray<SeedClinicSpec> = [
  {
    name: "Kibera Community Health Centre",
    kmhfrCode: "KMHFR-10001",
    locationSummary: "Nairobi - Kibera",
    accountHolderEmail: "admin.kibera@momhaven.co.ke",
    staff: [
      {
        email: "nurse.amina@momhaven.co.ke",
        fullName: "Amina Ochieng",
        isDesignatedVerifier: true,
      },
      {
        email: "clinician.david@momhaven.co.ke",
        fullName: "David Kamau",
        isDesignatedVerifier: false,
      },
    ],
  },
  {
    name: "Kisumu West MCH Clinic",
    kmhfrCode: "KMHFR-10002",
    locationSummary: "Kisumu - West",
    accountHolderEmail: "admin.kisumu@momhaven.co.ke",
    staff: [
      {
        email: "nurse.grace@momhaven.co.ke",
        fullName: "Grace Wanjiku",
        isDesignatedVerifier: true,
      },
      {
        email: "clinician.peter@momhaven.co.ke",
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
    const passwordHash = await bcrypt.hash(
      INITIAL_CLINIC_PASSWORD,
      BCRYPT_ROUNDS,
    );
    const verifiedAt = new Date();
    const summaryLines: string[] = [];

    for (const clinicSpec of SEED_CLINICS) {
      const existingClinic = await prisma.clinicFacility.findFirst({
        where: {
          isSeeded: true,
          name: { startsWith: clinicSpec.name },
        },
        include: {
          accountHolderUser: true,
          staffIdentities: {
            include: { user: true },
          },
        },
      });

      const accountHolder = existingClinic
        ? await prisma.userAccount.update({
            where: { id: existingClinic.accountHolderUserId },
            data: {
              email: clinicSpec.accountHolderEmail,
              passwordHash,
              role: UserRole.CLINIC_ACCOUNT_HOLDER,
              emailVerifiedAt: verifiedAt,
              isActive: true,
            },
          })
        : await prisma.userAccount.upsert({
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

      const clinic = existingClinic
        ? await prisma.clinicFacility.update({
            where: { id: existingClinic.id },
            data: {
              name: clinicSpec.name,
              kmhfrCode: clinicSpec.kmhfrCode,
              locationSummary: clinicSpec.locationSummary,
              isSeeded: true,
            },
          })
        : await prisma.clinicFacility.upsert({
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

      // Reset designated verifier flags before applying seed assignments so
      // uq_one_verifier_per_clinic is never violated during re-seeding.
      await prisma.clinicStaffIdentity.updateMany({
        where: { clinicId: clinic.id, isDesignatedVerifier: true },
        data: { isDesignatedVerifier: false },
      });

      const seededStaffEmails: string[] = [];

      for (const staffSpec of clinicSpec.staff) {
        const matchedExistingStaff =
          existingClinic?.staffIdentities.find(
            (item) =>
              item.fullName === staffSpec.fullName ||
              item.user.email === staffSpec.email,
          ) ?? null;

        const staffUser = matchedExistingStaff
          ? await prisma.userAccount.update({
              where: { id: matchedExistingStaff.userId },
              data: {
                email: staffSpec.email,
                passwordHash,
                role: UserRole.HEALTHCARE_WORKER,
                emailVerifiedAt: verifiedAt,
                isActive: true,
              },
            })
          : await prisma.userAccount.upsert({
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

        const existingStaff =
          matchedExistingStaff ??
          (await prisma.clinicStaffIdentity.findUnique({
            where: { userId: staffUser.id },
          }));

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

    console.log("Seeded MomHaven clinics and staff logins:");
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
