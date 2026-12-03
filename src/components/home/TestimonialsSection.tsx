import React from 'react';
import { CheckCircle2, Quote, Star } from 'lucide-react';
import { SAMPLE_TESTIMONIALS } from '../../data/sampleData';

export const TestimonialsSection: React.FC = () => {
  return (
    <section
      id="testimonials"
      aria-labelledby="testimonials-heading"
      className="py-16 sm:py-22 bg-[#F7F9FC] border-b border-slate-200/80"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-12">
          <div className="max-w-2xl">
            <p className="text-sm font-semibold text-[#0D9488] mb-2">
              Customer Testimonials
            </p>
            <h2
              id="testimonials-heading"
              className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-[#0A1628]"
            >
              What homeowners expect from a modern repair experience
            </h2>
            <p className="mt-3 text-sm sm:text-base text-slate-600 leading-relaxed">
              Sample customer feedback cards demonstrating how verified homeowner reviews and
              service outcomes will appear once live bookings launch.
            </p>
          </div>

          <p className="text-xs font-medium text-slate-500 whitespace-nowrap">
            Demo Content · Sample Reviews
          </p>
        </div>

        {/* 3 Customer Review Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {SAMPLE_TESTIMONIALS.map((review) => (
            <article
              key={review.id}
              className="bg-white rounded-2xl border border-slate-200/90 p-6 flex flex-col justify-between transition-all duration-200 hover:border-[#0D9488]/45 hover:shadow-md hover:shadow-[#0A1628]/5"
            >
              <div>
                {/* Rating & Demo Marker */}
                <div className="flex items-center justify-between gap-2 mb-4">
                  <div className="inline-flex items-center gap-1" aria-label={`Rated ${review.rating} out of 5`}>
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Star
                        key={i}
                        className="w-4 h-4 fill-amber-400 text-amber-400"
                      />
                    ))}
                    <span className="ml-1.5 font-mono text-xs font-semibold text-[#0A1628] tabular-nums">
                      {review.rating.toFixed(1)}
                    </span>
                  </div>
                  <Quote className="w-5 h-5 text-slate-200 shrink-0" aria-hidden="true" />
                </div>

                {/* Review Quote */}
                <blockquote className="text-sm text-slate-700 leading-relaxed">
                  “{review.quote}”
                </blockquote>

                {/* Concrete Outcome */}
                <div className="mt-4 flex items-start gap-2 text-xs text-[#0D9488] font-medium">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{review.outcome}</span>
                </div>
              </div>

              {/* Attribution Footer */}
              <div className="mt-6 pt-4 border-t border-slate-100">
                <p className="text-sm font-bold text-[#0A1628]">
                  {review.customerName}
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                  <span>{review.city}</span>
                  <span aria-hidden="true">·</span>
                  <span>{review.serviceUsed}</span>
                  <span aria-hidden="true">·</span>
                  <span className="text-slate-400">Demo review</span>
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
};
