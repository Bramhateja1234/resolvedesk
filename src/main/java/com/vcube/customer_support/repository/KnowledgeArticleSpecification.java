package com.vcube.customer_support.repository;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

import org.springframework.data.jpa.domain.Specification;

import com.vcube.customer_support.entity.KnowledgeArticle;

import jakarta.persistence.criteria.Predicate;

public final class KnowledgeArticleSpecification {

    private KnowledgeArticleSpecification() {
    }

    public static Specification<KnowledgeArticle> withFilters(
            String queryText,
            Integer categoryId,
            Boolean publishedOnly) {
        return (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();

            if (Boolean.TRUE.equals(publishedOnly)) {
                predicates.add(cb.isTrue(root.get("published")));
            } else if (Boolean.FALSE.equals(publishedOnly)) {
                predicates.add(cb.or(cb.isFalse(root.get("published")), cb.isNull(root.get("published"))));
            }
            if (categoryId != null) {
                predicates.add(cb.equal(root.get("category").get("categoryId"), categoryId));
            }
            if (queryText != null && !queryText.isBlank()) {
                String[] terms = queryText.trim().toLowerCase(Locale.ROOT).split("\\s+");
                List<Predicate> termMatches = new ArrayList<>();
                for (String term : terms) {
                    if (term.length() < 2) {
                        continue;
                    }
                    String pattern = "%" + term + "%";
                    termMatches.add(cb.or(
                            cb.like(cb.lower(root.get("title")), pattern),
                            cb.like(cb.lower(root.get("content")), pattern),
                            cb.like(cb.lower(cb.coalesce(root.get("tags"), "")), pattern)
                    ));
                }
                if (!termMatches.isEmpty()) {
                    predicates.add(cb.or(termMatches.toArray(new Predicate[0])));
                }
            }

            return cb.and(predicates.toArray(new Predicate[0]));
        };
    }
}
