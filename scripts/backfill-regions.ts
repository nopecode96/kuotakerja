import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { matchIndonesianRegionFromText } from "../src/lib/regions";

const prisma = new PrismaClient();

async function main() {
  const projects = await prisma.project.findMany({
    where: {
      OR: [
        { location: { not: null }, provinceId: null },
        { location: { not: null }, regencyId: null },
        { provinceId: { not: null }, placementLocations: { none: {} } },
      ],
    },
    select: {
      id: true,
      code: true,
      location: true,
      provinceId: true,
      regencyId: true,
      districtId: true,
    },
  });

  let updatedProjects = 0;
  for (const proj of projects) {
    let provId = proj.provinceId;
    let regId = proj.regencyId;
    let distId = proj.districtId;
    let label = proj.location;

    if (!provId || !regId) {
      const matched = await matchIndonesianRegionFromText(proj.location);
      if (matched) {
        provId = matched.provinceId;
        regId = matched.regencyId;
        distId = matched.districtId;
        label = matched.locationLabel || proj.location;
        await prisma.project.update({
          where: { id: proj.id },
          data: {
            provinceId: provId,
            regencyId: regId,
            districtId: distId,
          },
        });
      }
    }

    if (provId) {
      const existingPlacement = await prisma.projectPlacementLocation.findFirst({
        where: {
          projectId: proj.id,
          provinceId: provId,
          regencyId: regId,
        },
      });
      if (!existingPlacement && label) {
        await prisma.projectPlacementLocation.create({
          data: {
            projectId: proj.id,
            provinceId: provId,
            regencyId: regId,
            districtId: distId,
            label,
          },
        });
      }
    }
    updatedProjects += 1;
  }

  const candidates = await prisma.candidate.findMany({
    where: {
      domicile: { not: null },
      OR: [{ domicileProvinceId: null }, { domicileRegencyId: null }],
    },
    select: { id: true, fullName: true, domicile: true },
  });

  let updatedCandidates = 0;
  for (const cand of candidates) {
    const matched = await matchIndonesianRegionFromText(cand.domicile);
    if (!matched) continue;
    await prisma.candidate.update({
      where: { id: cand.id },
      data: {
        domicileProvinceId: matched.provinceId,
        domicileRegencyId: matched.regencyId,
        domicileDistrictId: matched.districtId,
      },
    });
    updatedCandidates += 1;
  }

  // Also backfill existing PT Mitra Karya tenant HQ if missing
  const mitraTenant = await prisma.tenant.findFirst({
    where: { slug: "mitra-karya", provinceId: null },
    select: { id: true },
  });
  let updatedTenants = 0;
  if (mitraTenant) {
    const bandung = await matchIndonesianRegionFromText("Kota Bandung");
    if (bandung) {
      await prisma.tenant.update({
        where: { id: mitraTenant.id },
        data: {
          headquartersLabel: bandung.locationLabel,
          provinceId: bandung.provinceId,
          regencyId: bandung.regencyId,
        },
      });
      updatedTenants += 1;
    }
  }

  console.log("Region backfill complete:", {
    updatedProjects,
    updatedCandidates,
    updatedTenants,
  });
}

main()
  .catch((err) => {
    console.error("Region backfill failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
