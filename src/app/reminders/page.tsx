import { redirect } from "next/navigation";
import {
  MotherRemindersClient,
  type ReminderTargetOption,
  type SerializedMotherReminder,
} from "@/components/MotherRemindersClient";
import { MotherShell } from "@/components/MotherShell";
import {
  ChildState,
  GrantTargetType,
  PregnancyState,
  UserRole,
} from "@/generated/prisma/client";
import { computeEffectiveChildState } from "@/lib/child";
import { en } from "@/lib/i18n";
import { formatDateOnly } from "@/lib/pregnancy";
import { prisma } from "@/lib/prisma";
import {
  deriveReminderDisplayGroup,
  toNairobiDateIso,
  toNairobiTimeHHMM,
} from "@/lib/reminders";
import { getServerSessionUser } from "@/lib/server-auth";

export default async function MotherRemindersPage() {
  const user = await getServerSessionUser();

  if (!user) {
    redirect("/login");
  }

  if (user.role !== UserRole.MOTHER) {
    redirect("/clinic");
  }

  const motherId = user.motherId;
  if (!motherId) {
    redirect("/home");
  }

  const [pregnancies, birthEvents, childProfiles, reminderPlans] =
    await Promise.all([
      prisma.pregnancyEpisode.findMany({
        where: { motherId },
        orderBy: { createdAt: "desc" },
        select: { id: true, currentState: true, createdAt: true },
      }),
      prisma.birthEvent.findMany({
        where: { pregnancy: { motherId } },
        orderBy: { createdAt: "desc" },
        select: { id: true, createdAt: true },
      }),
      prisma.childProfile.findMany({
        where: { motherId },
        orderBy: { createdAt: "desc" },
        include: {
          profileEntries: { where: { isCurrent: true }, take: 1 },
        },
      }),
      prisma.reminderPlan.findMany({
        where: { motherId },
        orderBy: { visitScheduledFor: "asc" },
        include: {
          creatingClinic: { select: { id: true, name: true } },
          motherCompletion: true,
          clinicAttendance: {
            include: {
              clinic: { select: { id: true, name: true } },
              recordedByStaff: { select: { fullName: true } },
            },
          },
        },
      }),
    ]);

  const activePregnancy =
    pregnancies.find((p) => p.currentState === PregnancyState.ACTIVE) ?? null;

  const pregnancyIdSet = new Set(pregnancies.map((p) => p.id));
  const birthEventIdSet = new Set(birthEvents.map((b) => b.id));
  const childNameById = new Map<string, string>();

  const targetOptions: ReminderTargetOption[] = [
    {
      key: `MOTHER:${motherId}`,
      targetType: "MOTHER",
      targetId: motherId,
      label: en.reminders.targetPersonal,
    },
  ];

  if (activePregnancy) {
    targetOptions.push({
      key: `PREGNANCY:${activePregnancy.id}`,
      targetType: "PREGNANCY",
      targetId: activePregnancy.id,
      label: `${en.reminders.targetPregnancyPrefix} (${formatDateOnly(activePregnancy.createdAt)})`,
    });
  }

  for (const birthEvent of birthEvents) {
    targetOptions.push({
      key: `BIRTH_EVENT:${birthEvent.id}`,
      targetType: "BIRTH_EVENT",
      targetId: birthEvent.id,
      label: `${en.reminders.targetBirthPrefix} (${formatDateOnly(birthEvent.createdAt)})`,
    });
  }

  for (const child of childProfiles) {
    const entry = child.profileEntries[0] ?? null;
    const dobIso = entry
      ? formatDateOnly(entry.dateOfBirth)
      : formatDateOnly(child.createdAt);
    const childName = entry?.fullName ?? en.children.unnamedChild;
    childNameById.set(child.id, childName);

    const effectiveState = computeEffectiveChildState(
      child.currentState,
      dobIso,
    );
    if (effectiveState === ChildState.ACTIVE) {
      targetOptions.push({
        key: `CHILD:${child.id}`,
        targetType: "CHILD",
        targetId: child.id,
        label: `${en.reminders.targetChildPrefix}: ${childName}`,
      });
    }
  }

  const reminders: SerializedMotherReminder[] = reminderPlans.map((plan) => {
    let targetLabel: string;
    if (plan.targetType === GrantTargetType.CHILD) {
      const name = childNameById.get(plan.targetId) ?? en.children.unnamedChild;
      targetLabel = `${en.reminders.targetChildPrefix}: ${name}`;
    } else if (plan.targetId === motherId) {
      targetLabel = en.reminders.targetPersonal;
    } else if (birthEventIdSet.has(plan.targetId)) {
      targetLabel = en.reminders.targetBirthPrefix;
    } else if (pregnancyIdSet.has(plan.targetId)) {
      targetLabel = en.reminders.targetPregnancyPrefix;
    } else {
      targetLabel = en.reminders.targetPersonal;
    }

    return {
      id: plan.id,
      title: plan.title,
      visitDateIso: toNairobiDateIso(plan.visitScheduledFor),
      visitTimeHHMM: toNairobiTimeHHMM(plan.visitScheduledFor),
      state: plan.state,
      displayGroup: deriveReminderDisplayGroup({
        state: plan.state,
        visitScheduledFor: plan.visitScheduledFor,
        motherCompletion: plan.motherCompletion,
      }),
      targetLabel,
      creatingClinicName: plan.creatingClinic?.name ?? null,
      motherCompletedAt: plan.motherCompletion
        ? toNairobiDateIso(plan.motherCompletion.completedAt)
        : null,
      clinicAttendance: plan.clinicAttendance
        ? {
            clinicName: plan.clinicAttendance.clinic.name,
            attendedDateIso: toNairobiDateIso(plan.clinicAttendance.attendedAt),
          }
        : null,
    };
  });

  return (
    <MotherShell activeTab="reminders">
      <MotherRemindersClient
        reminders={reminders}
        targetOptions={targetOptions}
      />
    </MotherShell>
  );
}
