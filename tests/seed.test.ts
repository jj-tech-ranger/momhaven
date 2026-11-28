import "dotenv/config";
import { afterAll, describe, expect, it } from "vitest";
import { UserRole } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";

const EXPECTED_CLINICS: ReadonlyArray<{
  readonly name: string;
  readonly kmhfrCode: string;
  readonly accountHolderEmail: string;
  readonly staffEmails: ReadonlyArray<string>;
}> = [
  {
    name: "Kibera Community Health Centre (Synthetic)",
    kmhfrCode: "SYN-10001",
    accountHolderEmail: "admin.kibera@demo.momhaven.test",
    staffEmails: [
      "nurse.amina@demo.momhaven.test",
      "clinician.david@demo.momhaven.test",
    ],
  },
  {
    name: "Kisumu West MCH Clinic (Synthetic)",
    kmhfrCode: "SYN-10002",
    accountHolderEmail: "admin.kisumu@demo.momhaven.test",
    staffEmails: [
      "nurse.grace@demo.momhaven.test",
      "clinician.peter@demo.momhaven.test",
    ],
  },
];

describe("synthetic clinic seed", () => {
  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("seeds both synthetic clinics with active account holders, 2 staff workers, 1 verifier each, and zero mothers or clinical entries", async () => {
    const clinics = await prisma.clinicFacility.findMany({
      where: { isSeeded: true },
      include: {
        accountHolderUser: true,
        staffIdentities: {
          include: {
            user: true,
          },
        },
      },
    });

    expect(clinics).toHaveLength(2);

    for (const expected of EXPECTED_CLINICS) {
      const clinic = clinics.find((item) => item.kmhfrCode === expected.kmhfrCode);
      expect(clinic).toBeDefined();
      if (!clinic) {
        continue;
      }

      expect(clinic.name).toBe(expected.name);
      expect(clinic.isSeeded).toBe(true);

      expect(clinic.accountHolderUser.email).toBe(expected.accountHolderEmail);
      expect(clinic.accountHolderUser.role).toBe(UserRole.CLINIC_ACCOUNT_HOLDER);
      expect(clinic.accountHolderUser.isActive).toBe(true);
      expect(clinic.accountHolderUser.emailVerifiedAt).not.toBeNull();

      const activeWorkers = clinic.staffIdentities.filter(
        (staff) =>
          staff.isActive &&
          staff.user.isActive &&
          staff.user.role === UserRole.HEALTHCARE_WORKER &&
          staff.user.emailVerifiedAt !== null,
      );
      expect(activeWorkers).toHaveLength(2);
      expect(activeWorkers.map((staff) => staff.user.email).sort()).toEqual(
        [...expected.staffEmails].sort(),
      );

      const designatedVerifiers = activeWorkers.filter(
        (staff) => staff.isDesignatedVerifier,
      );
      expect(designatedVerifiers).toHaveLength(1);
    }

    const [motherCount, recordEntryCount] = await Promise.all([
      prisma.mother.count(),
      prisma.recordEntry.count(),
    ]);

    expect(motherCount).toBe(0);
    expect(recordEntryCount).toBe(0);
  }, 15_000);
});
