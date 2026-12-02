import "dotenv/config";
import { afterAll, describe, expect, it } from "vitest";
import { UserRole } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";

const EXPECTED_CLINICS: ReadonlyArray<{
  readonly namePrefix: string;
  readonly staffNames: ReadonlyArray<string>;
}> = [
  {
    namePrefix: "Kibera Community Health Centre",
    staffNames: ["Amina Ochieng", "David Kamau"],
  },
  {
    namePrefix: "Kisumu West MCH Clinic",
    staffNames: ["Grace Wanjiku", "Peter Otieno"],
  },
];

describe("partner clinic seed", () => {
  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("seeds both partner clinics with active verified account holders, 2 active staff workers, and 1 designated verifier each", async () => {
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
      const clinic = clinics.find((item) =>
        item.name.startsWith(expected.namePrefix),
      );
      expect(clinic).toBeDefined();
      if (!clinic) {
        continue;
      }

      expect(clinic.isSeeded).toBe(true);
      expect(clinic.accountHolderUser.role).toBe(
        UserRole.CLINIC_ACCOUNT_HOLDER,
      );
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
      expect(activeWorkers.map((staff) => staff.fullName).sort()).toEqual(
        [...expected.staffNames].sort(),
      );

      const designatedVerifiers = activeWorkers.filter(
        (staff) => staff.isDesignatedVerifier,
      );
      expect(designatedVerifiers).toHaveLength(1);
    }
  }, 15_000);
});
