-- AlterTable
ALTER TABLE "ObservationAggregate" ADD COLUMN     "fullPpeInRiskZone" INTEGER,
ADD COLUMN     "presenceSamples" INTEGER,
ADD COLUMN     "riskSamples" INTEGER,
ADD COLUMN     "unverifiedInRiskZone" INTEGER,
ADD COLUMN     "unverifiedSamples" INTEGER,
ADD COLUMN     "withoutBoth" INTEGER,
ADD COLUMN     "withoutHelmet" INTEGER,
ADD COLUMN     "withoutVest" INTEGER;

-- CreateIndex
CREATE INDEX "ObservationAggregate_periodStart_idx" ON "ObservationAggregate"("periodStart");

-- As cinco parcelas somam exatamente o tempo em risco; linhas antigas ficam com tudo nulo ("sem dado").
ALTER TABLE "ObservationAggregate" ADD CONSTRAINT "ObservationAggregate_parcelas_do_risco" CHECK (
  num_nulls("presenceSamples", "unverifiedSamples", "riskSamples", "withoutHelmet", "withoutVest", "withoutBoth", "fullPpeInRiskZone", "unverifiedInRiskZone") = 8
  OR (num_nulls("presenceSamples", "unverifiedSamples", "riskSamples", "withoutHelmet", "withoutVest", "withoutBoth", "fullPpeInRiskZone", "unverifiedInRiskZone") = 0
    AND "riskSamples" = "withoutHelmet" + "withoutVest" + "withoutBoth" + "fullPpeInRiskZone" + "unverifiedInRiskZone"
    AND "riskSamples" + "unverifiedSamples" - "unverifiedInRiskZone" <= "presenceSamples")
);
